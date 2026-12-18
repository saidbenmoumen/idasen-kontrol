.pragma library
.import "SlotModel.js" as SlotModel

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
    missingPackages: []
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
    helperFailures = connectAttempts = connectNotBefore = 0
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
    slots: SlotModel.slotsToStored(state.slots)
  }, null, 2) + "\n")
}

function setStayDisconnected(stay) {
  if (state.stayDisconnected === stay) return
  state.stayDisconnected = stay
  persist()
  broadcast()
}

function setSlots(slots) {
  state.slots = slots
  persist()
  broadcast()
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
// none of that name.
function glideToSlot(name) {
  if (!stateLoaded) return "not-connected"
  var slot = SlotModel.findSlot(state.slots, name)
  if (!slot) return "unknown-slot"
  return send("glide " + slot.heightMm.toFixed(1))
}

// Save the live Height as a new Slot. Also answers "empty", "too-long" or
// "taken" for the name, and "moving".
function addSlot(name) {
  if (!stateLoaded) return "not-loaded"
  var problem = SlotModel.validateName(state.slots, name) || restingProblem()
  if (problem === "") setSlots(SlotModel.addSlot(state.slots, name, state.heightMm))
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
  setSlots(slots)
  return ""
}

function deleteSlot(name) {
  if (!stateLoaded) return "not-loaded"
  if (!SlotModel.findSlot(state.slots, name)) return "unknown-slot"
  setSlots(SlotModel.deleteSlot(state.slots, name))
  return ""
}
