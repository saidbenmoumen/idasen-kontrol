.pragma library
.import "SlotModel.js" as SlotModel
.import "AutoMove.js" as AutoMove

// One store for every copy of the widget, of which there is one per monitor,
// so the copies never disagree and the Desk is only ever driven once. The
// first member to join leads: it alone runs the helper, owns the state file
// and talks to Bluetooth, and the next takes over when it goes.
//
// A member is a DeskStoreMember, and the only file that may use what holds
// state here: the shell gives a plugin's entry file a store of its own, which
// no member is in. The actions at the end are what the panel and the shell
// commands ask a member for; they answer "" when they acted and the reason
// when they did not.

// BlueZ never reconnects the Desk by itself, so the store retries: this long
// after the first failed attempt, then the next, then the last from then on.
var CONNECT_RETRY_MS = [5000, 15000, 60000]

// How long the helper stays down before it is started again, by how many
// runs in a row ended before the Desk could be used.
var HELPER_RETRY_MS = [1000, 5000, 15000, 60000]

// How long disconnect() gives the helper to stop the Desk and go, and then
// Bluetooth to drop the connection, before moving on regardless.
var HELPER_EXIT_MS = 1500
var DISCONNECT_MS = 5000

// How often a Hold has to be repeated; the helper stops the Desk after 500 ms
// without one.
var HOLD_REPEAT_MS = 200

var MINUTE_MS = 60000
// The longest the leader waits before looking at the clock while Auto move
// is on: a timer does not count the time the computer sleeps.
var AUTO_CHECK_MS = 60000
// How soon Auto move tries again when the Glide it was due to start could not
// be sent.
var AUTO_RETRY_MS = 10000

var FINAL_ERRORS = ["usage", "missing-binding", "bluetooth-unavailable", "not-paired", "link-failed", "internal"]
var GLIDE_STATES = ["started", "arrived", "cancelled", "stalled"]
var ADDRESS = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/i
var MAX_LINE_LENGTH = 1024
// Of a Desk's name, a package's name and the Slot name in a notification.
var MAX_TEXT_LENGTH = 64
var MAX_PACKAGES = 8
// The panel shows a package's name in a command to type.
var PACKAGE = /^[a-z0-9][a-z0-9@._+-]*$/

var members = []
var leader = null

// What every member mirrors. Heights are millimetres. heightMm is 0 until
// the helper has read the Height, and the Desk cannot be moved before that.
var state = freshState()

var stateLoaded = false
// What the state file held when it could not be read as one, until it has
// been set aside.
var unreadableState = ""
var bluetoothOn = false
var helperRunning = false
var helperReady = false
var helperBlocked = false
var helperFailures = 0
var helperNotBefore = 0
var connectAttempts = 0
var connectNotBefore = 0
// "" or, while disconnect() is under way, "stopping" then "leaving".
var disconnectPhase = ""
var disconnectDeadline = 0
// When the Desk was sent to, or found at, the Slot Auto move is at.
var autoSince = 0

function freshState() {
  return {
    deskAddress: "",
    deskPaired: false,
    deskConnected: false,
    deskConnecting: false,
    deskName: "",
    heightMm: 0,
    deskMoving: false,
    glideState: "",
    glideTargetMm: 0,
    slots: [],
    stayDisconnected: false,
    helperError: "",
    missingPackages: [],
    // Auto move's settings, see AutoMove.js; then, while it is on, the Slot
    // it is at and when it goes on to the next, in milliseconds since the
    // epoch.
    autoMove: [],
    autoOn: false,
    autoSlot: "",
    autoNextAt: 0
  }
}

function join(member) {
  if (members.indexOf(member) !== -1) return
  members.push(member)
  member.syncFromStore(state)
  if (!leader) lead(member)
}

function leave(member) {
  var index = members.indexOf(member)
  if (index === -1) return
  members.splice(index, 1)
  if (leader !== member) return
  leader = null
  member.leading = false
  // The helper is killed with its member, when the shell quits, the plugin is
  // reloaded or the leader's monitor goes away, and does not get to write its
  // stops. The Desk stops by itself in under about a second, and a Glide that
  // was under way is lost. The next helper waits that out.
  if (helperRunning) helperNotBefore = Date.now() + HELPER_RETRY_MS[0]
  helperStopped()
  if (members.length === 0) {
    // Nothing is left to keep the store true, so the next member starts over,
    // though not past a missing binding.
    var fresh = freshState()
    if (helperBlocked) {
      fresh.helperError = state.helperError
      fresh.missingPackages = state.missingPackages
    }
    state = fresh
    stateLoaded = bluetoothOn = false
    unreadableState = ""
    helperFailures = connectAttempts = connectNotBefore = autoSince = 0
    disconnectPhase = ""
    return
  }
  lead(members[0])
  broadcast()
}

function lead(member) {
  leader = member
  member.leading = true
  if (!helperBlocked) member.discover()
  evaluate()
  wakeForAuto()
}

function broadcast() {
  for (var i = 0; i < members.length; i++) members[i].syncFromStore(state)
}

function retryDelay(steps, count) {
  return steps[Math.max(0, Math.min(count, steps.length - 1))]
}

// Does what is due now, the helper's start, a Connect or a step of
// disconnect(), and has the leader call woke() when the next thing is. Only
// one of the three is ever waited for.
function evaluate() {
  if (!leader) return
  var now = Date.now()
  var wakeAt = 0
  var startHelper = false
  var connect = false
  var disconnect = false

  if (disconnectPhase !== "" && !state.deskConnected && !state.deskConnecting) {
    disconnectPhase = ""
  } else if (disconnectPhase === "stopping" && (!helperRunning || now >= disconnectDeadline)) {
    disconnectPhase = "leaving"
    disconnectDeadline = now + DISCONNECT_MS
    disconnect = true
  } else if (disconnectPhase === "leaving" && now >= disconnectDeadline) {
    // Still connected: show it as it is.
    disconnectPhase = ""
  }
  if (disconnectPhase !== "") wakeAt = disconnectDeadline

  var wantHelper = state.deskConnected && state.deskAddress !== "" && !helperBlocked && disconnectPhase === ""
  if (!state.deskConnected) helperFailures = 0
  if (wantHelper && !helperRunning) {
    if (now >= helperNotBefore) startHelper = true
    else wakeAt = helperNotBefore
  }

  var wantConnect = stateLoaded && bluetoothOn && state.deskPaired && !state.deskConnected
    && !state.stayDisconnected && disconnectPhase === ""
  if (!wantConnect) {
    connectAttempts = connectNotBefore = 0
  } else if (!state.deskConnecting && now >= connectNotBefore) {
    connect = true
    connectNotBefore = wakeAt = now + retryDelay(CONNECT_RETRY_MS, connectAttempts)
    connectAttempts++
  } else if (now < connectNotBefore) {
    wakeAt = connectNotBefore
  }

  if (wakeAt > 0) leader.wakeAfter(Math.max(1, wakeAt - now))
  else leader.cancelWake()
  // Last, because the leader may report back from inside these.
  if (startHelper) {
    helperRunning = true
    leader.startHelper(state.deskAddress)
  }
  if (connect) leader.connectDesk()
  if (disconnect) leader.disconnectDesk()
}

function cleanText(text) {
  return String(text === undefined || text === null ? "" : text)
    .replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, MAX_TEXT_LENGTH)
}

function cleanPackages(packages) {
  var out = []
  if (!Array.isArray(packages)) return out
  for (var i = 0; i < packages.length && out.length < MAX_PACKAGES; i++)
    if (typeof packages[i] === "string" && packages[i].length <= MAX_TEXT_LENGTH && PACKAGE.test(packages[i])) out.push(packages[i])
  return out
}

// Puts the values in a translated string's %1, %2 and so on, each as it is:
// a Desk's name, or the Slot name a key binding passed, may hold a "%1".
function fillText(template, values) {
  return String(template).replace(/%([1-9])/g, function (placeholder, number) {
    var value = values[number - 1]
    return value === undefined ? placeholder : String(value)
  })
}

function helperStopped() {
  helperRunning = helperReady = false
  state.heightMm = 0
  state.deskMoving = false
  state.glideState = ""
  state.glideTargetMm = 0
}

// The leader's reports. A member that does not lead is not listened to.

function woke(member) {
  if (member === leader) evaluate()
}

// What Bluetooth says about the Desk: { bluetoothOn, paired, connected,
// connecting, name }.
function deskChanged(member, facts) {
  if (member !== leader) return
  var wasConnected = state.deskConnected
  var wasConnecting = state.deskConnecting
  bluetoothOn = facts.bluetoothOn === true
  state.deskPaired = facts.paired === true
  state.deskConnected = state.deskPaired && facts.connected === true
  state.deskConnecting = state.deskPaired && !state.deskConnected && facts.connecting === true
  state.deskName = cleanText(facts.name)
  // What ended the helper on one connection says nothing of the next.
  if (wasConnected !== state.deskConnected && !helperBlocked) state.helperError = ""
  // Auto move is not taken up again by a Desk that comes back.
  if (wasConnected && !state.deskConnected) endAuto()
  // The wait before the next attempt runs from the end of a failed one.
  if (wasConnecting && !state.deskConnecting && !state.deskConnected)
    connectNotBefore = Date.now() + retryDelay(CONNECT_RETRY_MS, connectAttempts - 1)
  evaluate()
  broadcast()
}

// The set of Paired devices changed, so the Desk may have been Paired or
// forgotten.
function pairedDevicesChanged(member) {
  if (member === leader && !helperBlocked) member.discover()
}

// One line of the helper's output, from either of its modes.
function helperSaid(member, line) {
  if (member !== leader || typeof line !== "string" || line.length > MAX_LINE_LENGTH) return
  var event = null
  try { event = JSON.parse(line) } catch (e) { return }
  if (!event || typeof event !== "object") return

  if (event.event === "discovery") {
    var desk = event.desk
    state.deskAddress = desk && typeof desk.address === "string" && ADDRESS.test(desk.address) ? desk.address : ""
    state.helperError = ""
  } else if (event.event === "desk") {
    if (!helperRunning) return
    helperReady = true
    state.helperError = ""
  } else if (event.event === "height") {
    if (!helperReady || typeof event.height !== "number" || !isFinite(event.height) || event.height <= 0) return
    state.heightMm = event.height
    state.deskMoving = event.moving === true
  } else if (event.event === "glide") {
    if (!helperReady || GLIDE_STATES.indexOf(event.state) === -1) return
    state.glideState = event.state
    if (typeof event.target === "number" && isFinite(event.target)) state.glideTargetMm = event.target
  } else if (event.event === "error") {
    if (event.reason === "unknown-command" || event.reason === "not-ready") {
      console.warn("idasen-kontrol: the helper refused a command (" + event.reason + ")")
      return
    }
    state.helperError = FINAL_ERRORS.indexOf(event.reason) === -1 ? "internal" : event.reason
    if (event.reason === "missing-binding") {
      // Nothing the helper does can work until the package is installed and
      // the shell restarted.
      helperBlocked = true
      state.missingPackages = cleanPackages(event.packages)
    }
  } else {
    return
  }
  if (event.event === "discovery" || event.event === "error") evaluate()
  broadcast()
}

// The helper's serve mode ended.
function helperExited(member) {
  if (member !== leader) return
  helperFailures = helperReady ? 0 : helperFailures + 1
  helperNotBefore = Date.now() + retryDelay(HELPER_RETRY_MS, helperFailures)
  helperStopped()
  evaluate()
  broadcast()
}

// The text of the state file, "" when there is none. Only the first read
// counts: after it the store is the truth and the file its copy. A file that
// cannot be read as a state reads as an empty one, and the first save would
// leave nothing of it, so its text is kept for persist() to set aside.
function stateRead(member, text) {
  if (member !== leader || stateLoaded) return
  var stored = null
  try { stored = JSON.parse(text) } catch (e) { stored = null }
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    if (typeof text === "string" && text.trim() !== "") unreadableState = text
    stored = {}
  }
  state.slots = SlotModel.slotsFromStored(stored.slots)
  state.autoMove = AutoMove.settingsFromStored(stored.autoMove, state.slots)
  state.stayDisconnected = stored.stayDisconnected === true
  stateLoaded = true
  evaluate()
  broadcast()
}

function persist() {
  if (!stateLoaded || !leader) return
  if (unreadableState !== "") {
    leader.backUpState(unreadableState)
    unreadableState = ""
  }
  leader.writeState(JSON.stringify({
    version: 1,
    stayDisconnected: state.stayDisconnected,
    slots: SlotModel.slotsToStored(state.slots),
    autoMove: AutoMove.settingsToStored(state.autoMove)
  }, null, 2) + "\n")
}

function setStayDisconnected(stay) {
  if (state.stayDisconnected === stay) return
  state.stayDisconnected = stay
  persist()
  broadcast()
}

// The Slots and Auto move's settings change together, as the settings follow
// the Slot they are for.
function setSlots(slots, autoMove) {
  state.slots = slots
  state.autoMove = autoMove
  refreshAuto()
  persist()
  broadcast()
}

// Auto move.

function autoSteps() {
  return AutoMove.steps(state.autoMove, state.slots)
}

function wakeForAuto() {
  if (!leader) return
  if (state.autoOn) leader.wakeAutoAfter(Math.max(1, Math.min(AUTO_CHECK_MS, state.autoNextAt - Date.now())))
  else leader.cancelAutoWake()
}

function endAuto() {
  state.autoOn = false
  state.autoSlot = ""
  state.autoNextAt = 0
  autoSince = 0
  if (leader) leader.cancelAutoWake()
}

// From now, the Desk stays at the step's Slot for its Stay.
function beginStay(step) {
  var now = Date.now()
  state.autoOn = true
  state.autoSlot = step.name
  state.autoNextAt = now + step.minutes * MINUTE_MS
  autoSince = now
  wakeForAuto()
}

// After the Slots or the settings changed: Auto move ends when there is no
// longer anything to go between, and the time left at the Slot it is at
// follows a change to that Slot's Stay.
function refreshAuto() {
  if (!state.autoOn) return
  var steps = autoSteps()
  if (steps.length < AutoMove.MIN_STEPS) {
    endAuto()
    return
  }
  var step = AutoMove.findStep(steps, state.autoSlot)
  if (step && autoSince > 0) state.autoNextAt = autoSince + step.minutes * MINUTE_MS
  wakeForAuto()
}

// The leader's Auto move timer. Its waits are capped, so it is often early.
function autoWoke(member) {
  if (member !== leader || !state.autoOn) return
  var now = Date.now()
  if (now >= state.autoNextAt) {
    var next = AutoMove.nextStep(autoSteps(), state.slots, state.autoSlot)
    if (next && send("glide " + next.heightMm.toFixed(1)) === "") {
      beginStay(next)
    } else {
      state.autoNextAt = now + AUTO_RETRY_MS
    }
    broadcast()
  }
  wakeForAuto()
}

function send(command) {
  if (!leader || !helperReady || disconnectPhase !== "") return "not-connected"
  leader.sendHelper(command)
  return ""
}

function isDirection(direction) {
  return direction === "up" || direction === "down"
}

// "" when the Desk is at rest at a known Height, the only time that Height
// may be saved.
function restingProblem() {
  if (!helperReady || state.heightMm <= 0) return "not-connected"
  return state.deskMoving ? "moving" : ""
}

// The actions. Before the state file has been read, the ones that would
// write it answer "not-loaded".

// Connect now, and keep the Desk connected from now on.
function connect() {
  if (!stateLoaded) return "not-loaded"
  setStayDisconnected(false)
  connectAttempts = connectNotBefore = 0
  evaluate()
  return ""
}

// Stop the Desk, disconnect it, and leave it alone until connect().
function disconnect() {
  if (!stateLoaded) return "not-loaded"
  // Saved first, so that a crash on the way cannot bring the Desk back at
  // the next start.
  setStayDisconnected(true)
  endAuto()
  if (leader && disconnectPhase === "" && (state.deskConnected || state.deskConnecting)) {
    // The helper stops the Desk on its way out. Disconnecting first would
    // cut the stop off.
    disconnectPhase = "stopping"
    disconnectDeadline = Date.now() + HELPER_EXIT_MS
    if (helperRunning) leader.stopHelper()
  }
  evaluate()
  broadcast()
  return ""
}

// Start a Hold, or keep it alive: repeat every HOLD_REPEAT_MS for as long as
// the control is pressed.
function hold(direction) {
  return isDirection(direction) ? send("hold " + direction) : "unknown-direction"
}

function release() {
  return send("release")
}

function nudge(direction) {
  return isDirection(direction) ? send("nudge " + direction) : "unknown-direction"
}

function stop() {
  return send("stop")
}

// The name is matched ignoring case and surrounding spaces. Before the state
// file has been read no Slot is known yet, which is not to say that there is
// none of that name. While Auto move is on, a Glide to one of its Slots
// starts that Slot's Stay.
function glideToSlot(name) {
  if (!stateLoaded) return "not-connected"
  var slot = SlotModel.findSlot(state.slots, name)
  if (!slot) return "unknown-slot"
  var problem = send("glide " + slot.heightMm.toFixed(1))
  var step = problem === "" && state.autoOn ? AutoMove.findStep(autoSteps(), slot.name) : null
  if (step) {
    beginStay(step)
    broadcast()
  }
  return problem
}

// Save the live Height as a new Slot. Also answers "empty", "too-long" or
// "taken" for the name, and "moving".
function addSlot(name) {
  if (!stateLoaded) return "not-loaded"
  var problem = SlotModel.validateName(state.slots, name) || restingProblem()
  if (problem === "") setSlots(SlotModel.addSlot(state.slots, name, state.heightMm), state.autoMove)
  return problem
}

// Rename a Slot and, when asked to, move it to the live Height: both or
// neither. Also answers "unknown-slot", as addSlot() does for the new name,
// and "moving" when the Height was to change.
function editSlot(name, newName, useCurrentHeight) {
  if (!stateLoaded) return "not-loaded"
  if (!SlotModel.findSlot(state.slots, name)) return "unknown-slot"
  var problem = SlotModel.validateName(state.slots, newName, name) || (useCurrentHeight ? restingProblem() : "")
  if (problem !== "") return problem
  var slots = SlotModel.renameSlot(state.slots, name, newName)
  if (useCurrentHeight) slots = SlotModel.setSlotHeight(slots, newName, state.heightMm)
  if (state.autoOn && SlotModel.sameName(state.autoSlot, name)) state.autoSlot = SlotModel.cleanName(newName)
  setSlots(slots, AutoMove.renameSlot(state.autoMove, name, newName))
  return ""
}

function deleteSlot(name) {
  if (!stateLoaded) return "not-loaded"
  if (!SlotModel.findSlot(state.slots, name)) return "unknown-slot"
  setSlots(SlotModel.deleteSlot(state.slots, name), AutoMove.deleteSlot(state.autoMove, name))
  return ""
}

// Choose a Slot for Auto move, or leave it out. Answers "unknown-slot" for a
// Slot there is not.
function setAutoEnabled(name, enabled) {
  if (!stateLoaded) return "not-loaded"
  if (!SlotModel.findSlot(state.slots, name)) return "unknown-slot"
  setSlots(state.slots, AutoMove.setEnabled(state.autoMove, state.slots, name, enabled === true))
  return ""
}

// Set a Slot's Stay, in whole minutes. Also answers "unknown-minutes" for a
// Stay outside AutoMove's limits.
function setAutoMinutes(name, minutes) {
  if (!stateLoaded) return "not-loaded"
  if (!SlotModel.findSlot(state.slots, name)) return "unknown-slot"
  if (!AutoMove.isMinutes(minutes)) return "unknown-minutes"
  setSlots(state.slots, AutoMove.setMinutes(state.autoMove, state.slots, name, minutes))
  return ""
}

// Start Auto move: it stays at the chosen Slot the Desk is at, or else
// glides to the nearest one first. Answers "few-slots" or "few-steps" while
// it is not set up, see AutoMove.problem(), and "not-connected" while the
// Desk cannot be moved.
function startAuto() {
  if (!stateLoaded) return "not-loaded"
  var problem = AutoMove.problem(state.autoMove, state.slots)
  if (problem !== "") return problem
  if (!helperReady || state.heightMm <= 0 || disconnectPhase !== "") return "not-connected"
  var first = AutoMove.firstStep(autoSteps(), state.heightMm)
  if (!first.there) {
    problem = send("glide " + first.step.heightMm.toFixed(1))
    if (problem !== "") return problem
  }
  beginStay(first.step)
  broadcast()
  return ""
}

// Turn Auto move off. A Glide it started carries on.
function stopAuto() {
  if (!state.autoOn) return ""
  endAuto()
  broadcast()
  return ""
}
