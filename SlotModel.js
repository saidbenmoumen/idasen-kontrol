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
