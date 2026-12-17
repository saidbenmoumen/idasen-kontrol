.pragma library

var MAX_NAME_LENGTH = 24

function cleanName(name) {
  return String(name === undefined || name === null ? "" : name).trim()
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

// Lowest Height first. Equal Heights keep their order by index, because the
// shell's JS engine does not promise a stable Array.sort.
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

function isHeight(heightMm) {
  return typeof heightMm === "number" && isFinite(heightMm)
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
