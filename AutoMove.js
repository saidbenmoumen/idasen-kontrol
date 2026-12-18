.pragma library
.import "SlotModel.js" as SlotModel

// Auto move takes the Desk through the Slots chosen for it in turn, lowest
// first and round again, keeping it at each for that Slot's Stay. Its
// settings are a list of { name, enabled, minutes }, one entry for each Slot
// that has been given any. A Slot without one is not chosen, and has the
// default Stay.

var MIN_MINUTES = 5
var MAX_MINUTES = 240
var STEP_MINUTES = 5
var DEFAULT_MINUTES = 30
// Fewer chosen Slots than this leave nothing to go between.
var MIN_STEPS = 2

function isMinutes(minutes) {
  return typeof minutes === "number" && minutes % 1 === 0 && minutes >= MIN_MINUTES && minutes <= MAX_MINUTES
}

function copySettings(settings) {
  var out = []
  for (var i = 0; i < settings.length; i++)
    out.push({ name: settings[i].name, enabled: settings[i].enabled, minutes: settings[i].minutes })
  return out
}

function copyStep(step) {
  return { name: step.name, heightMm: step.heightMm, minutes: step.minutes }
}

// { enabled, minutes } of one Slot, the defaults when it has none.
function settingFor(settings, name) {
  var index = SlotModel.indexOfName(settings, name)
  if (index === -1) return { enabled: false, minutes: DEFAULT_MINUTES }
  return { enabled: settings[index].enabled, minutes: settings[index].minutes }
}

// Only a Slot there is can be given settings, and only usable ones.
function withSetting(settings, slots, name, enabled, minutes) {
  var out = copySettings(settings)
  var slot = SlotModel.findSlot(slots, name)
  if (!slot || typeof enabled !== "boolean" || !isMinutes(minutes)) return out
  var entry = { name: slot.name, enabled: enabled, minutes: minutes }
  var index = SlotModel.indexOfName(out, name)
  if (index === -1) out.push(entry)
  else out[index] = entry
  return out
}

function setEnabled(settings, slots, name, enabled) {
  return withSetting(settings, slots, name, enabled, settingFor(settings, name).minutes)
}

function setMinutes(settings, slots, name, minutes) {
  return withSetting(settings, slots, name, settingFor(settings, name).enabled, minutes)
}

// The Stay one step up (direction > 0) or down from minutes: the next
// multiple of the step, within the limits.
function stepMinutes(minutes, direction) {
  var from = isMinutes(minutes) ? minutes : DEFAULT_MINUTES
  var next = direction > 0
    ? (Math.floor(from / STEP_MINUTES) + 1) * STEP_MINUTES
    : (Math.ceil(from / STEP_MINUTES) - 1) * STEP_MINUTES
  return Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, next))
}

// The settings follow a Slot that is renamed.
function renameSlot(settings, name, newName) {
  var out = copySettings(settings)
  var index = SlotModel.indexOfName(out, name)
  if (index === -1) return out
  var clash = SlotModel.indexOfName(out, newName)
  if (clash !== -1 && clash !== index) {
    out.splice(clash, 1)
    if (clash < index) index--
  }
  out[index].name = SlotModel.cleanName(newName)
  return out
}

function deleteSlot(settings, name) {
  var out = copySettings(settings)
  var index = SlotModel.indexOfName(out, name)
  if (index !== -1) out.splice(index, 1)
  return out
}

// The chosen Slots in the order they are gone through, lowest first:
// [{ name, heightMm, minutes }].
function steps(settings, slots) {
  var ordered = SlotModel.sortedSlots(slots)
  var out = []
  for (var i = 0; i < ordered.length; i++) {
    var setting = settingFor(settings, ordered[i].name)
    if (setting.enabled) out.push({ name: ordered[i].name, heightMm: ordered[i].heightMm, minutes: setting.minutes })
  }
  return out
}

// "" when Auto move can run. Otherwise "few-slots" while there are fewer
// than two Slots, and "few-steps" while fewer than two are chosen.
function problem(settings, slots) {
  if (slots.length < MIN_STEPS) return "few-slots"
  if (steps(settings, slots).length < MIN_STEPS) return "few-steps"
  return ""
}

function findStep(steps, name) {
  var index = SlotModel.indexOfName(steps, name)
  return index === -1 ? null : copyStep(steps[index])
}

// Where Auto move begins from the live Height: { step, there }. It stays at
// the chosen Slot the Desk is at, if it is at one, and otherwise glides to
// the nearest, the lower of two as near.
function firstStep(steps, heightMm) {
  if (steps.length === 0) return null
  var current = SlotModel.currentSlot(steps, heightMm)
  if (current) return { step: findStep(steps, current.name), there: true }
  var nearest = steps[0]
  for (var i = 1; i < steps.length; i++)
    if (Math.abs(steps[i].heightMm - heightMm) < Math.abs(nearest.heightMm - heightMm)) nearest = steps[i]
  return { step: copyStep(nearest), there: false }
}

// The step after the named Slot, round to the lowest after the highest. A
// Slot that is not chosen, or no longer, is followed by the next chosen one
// above it, and a name that is no Slot by the lowest step.
function nextStep(steps, slots, name) {
  if (steps.length === 0) return null
  var ordered = SlotModel.sortedSlots(slots)
  var position = SlotModel.indexOfName(ordered, name)
  if (position === -1) return copyStep(steps[0])
  for (var k = 1; k <= ordered.length; k++) {
    var step = findStep(steps, ordered[(position + k) % ordered.length].name)
    if (step) return step
  }
  return copyStep(steps[0])
}

function settingsToStored(settings) {
  return copySettings(settings)
}

// Never throws: anything that is not a list reads as no settings. Entries for
// a Slot there is not are dropped, a Stay that is not one reads as the
// default, and of two entries for one Slot the first is kept.
function settingsFromStored(stored, slots) {
  if (!Array.isArray(stored)) return []
  var out = []
  for (var i = 0; i < stored.length; i++) {
    var entry = stored[i]
    if (!entry || typeof entry.name !== "string" || SlotModel.indexOfName(out, entry.name) !== -1) continue
    out = withSetting(out, slots, entry.name, entry.enabled === true,
      isMinutes(entry.minutes) ? entry.minutes : DEFAULT_MINUTES)
  }
  return out
}
