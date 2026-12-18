.pragma library

var MAX_NAME_LENGTH = 24
var CURRENT_TOLERANCE_MM = 5
// No desk stands higher: the Desk this was built with tops out near 1275 mm.
// A stored number outside 0 to this is not a Height.
var MAX_HEIGHT_MM = 3000

function cleanName(name) {
  return String(name === undefined || name === null ? "" : name).trim()
}

function sameName(name, other) {
  return cleanName(name).toLowerCase() === cleanName(other).toLowerCase()
}

function indexOfName(slots, name) {
  var key = cleanName(name).toLowerCase()
  for (var i = 0; i < slots.length; i++)
    if (slots[i].name.toLowerCase() === key) return i
  return -1
}

// "" when the name is usable, otherwise "empty", "too-long" or "taken".
// editingName is the current name of the Slot being renamed, which may keep it.
function validateName(slots, name, editingName) {
  var cleaned = cleanName(name)
  if (cleaned === "") return "empty"
  if (cleaned.length > MAX_NAME_LENGTH) return "too-long"
  var clash = indexOfName(slots, cleaned)
  if (clash !== -1 && clash !== indexOfName(slots, editingName)) return "taken"
  return ""
}

// Lowest Height first. Equal Heights keep their order by index, because
// Array.sort is not stable in the shell's JS engine, unlike in Node.
function sortedSlots(slots) {
  var rows = []
  for (var i = 0; i < slots.length; i++)
    rows.push({ index: i, slot: { name: slots[i].name, heightMm: slots[i].heightMm } })
  rows.sort(function (a, b) {
    return a.slot.heightMm - b.slot.heightMm || a.index - b.index
  })
  var out = []
  for (var j = 0; j < rows.length; j++) out.push(rows[j].slot)
  return out
}

// A Height is shown in whole centimetres: the number to format.
function centimetres(heightMm) {
  return Math.round(heightMm / 10)
}

function isHeight(heightMm) {
  return typeof heightMm === "number" && heightMm >= 0 && heightMm <= MAX_HEIGHT_MM
}

function addSlot(slots, name, heightMm) {
  if (validateName(slots, name) !== "" || !isHeight(heightMm)) return sortedSlots(slots)
  return sortedSlots(slots.concat([{ name: cleanName(name), heightMm: heightMm }]))
}

function findSlot(slots, name) {
  var index = indexOfName(slots, name)
  return index === -1 ? null : { name: slots[index].name, heightMm: slots[index].heightMm }
}

function renameSlot(slots, name, newName) {
  var out = sortedSlots(slots)
  var index = indexOfName(out, name)
  if (index !== -1 && validateName(out, newName, name) === "") out[index].name = cleanName(newName)
  return out
}

function setSlotHeight(slots, name, heightMm) {
  var out = sortedSlots(slots)
  var index = indexOfName(out, name)
  if (index === -1 || !isHeight(heightMm)) return out
  out[index].heightMm = heightMm
  return sortedSlots(out)
}

function deleteSlot(slots, name) {
  var out = sortedSlots(slots)
  var index = indexOfName(out, name)
  if (index !== -1) out.splice(index, 1)
  return out
}

// The nearest Slot within the tolerance of the live Height, or null. Distances
// are compared in whole tenths of a millimetre, the Desk's resolution, so that
// float error cannot push a Slot exactly at the tolerance outside it.
function currentSlot(slots, heightMm) {
  if (!isHeight(heightMm)) return null
  var ordered = sortedSlots(slots)
  var nearest = null
  var nearestTenths = CURRENT_TOLERANCE_MM * 10
  for (var i = 0; i < ordered.length; i++) {
    var tenths = Math.round(Math.abs(ordered[i].heightMm - heightMm) * 10)
    if (tenths > nearestTenths || (nearest !== null && tenths === nearestTenths)) continue
    nearest = ordered[i]
    nearestTenths = tenths
  }
  return nearest
}

function slotsToStored(slots) {
  return sortedSlots(slots)
}

// Never throws: anything that is not a list reads as no Slots, and entries
// that are not valid Slots are dropped. Of two entries sharing a name, the
// first is kept.
function slotsFromStored(stored) {
  if (!Array.isArray(stored)) return []
  var out = []
  for (var i = 0; i < stored.length; i++) {
    var entry = stored[i]
    if (!entry || typeof entry.name !== "string") continue
    out = addSlot(out, entry.name, entry.heightMm)
  }
  return out
}
