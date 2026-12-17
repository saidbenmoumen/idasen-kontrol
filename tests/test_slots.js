const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "..", "SlotModel.js"), "utf8")
  .replace(/^\.pragma library\s*/m, "");
const SlotModel = vm.createContext({});
vm.runInContext(source, SlotModel, { filename: "SlotModel.js" });

// Values built inside the vm context have that context's prototypes, which
// deepStrictEqual treats as different from the literals written here.
const plain = value => JSON.parse(JSON.stringify(value));

test("a Slot name is required", () => {
  assert.equal(SlotModel.validateName([], ""), "empty");
  assert.equal(SlotModel.validateName([], "   "), "empty");
  assert.equal(SlotModel.validateName([], null), "empty");
  assert.equal(SlotModel.validateName([], undefined), "empty");
});

test("a Slot name is at most 24 characters once trimmed", () => {
  assert.equal(SlotModel.validateName([], "abcdefghijklmnopqrstuvwx"), "");
  assert.equal(SlotModel.validateName([], "abcdefghijklmnopqrstuvwxy"), "too-long");
  assert.equal(SlotModel.validateName([], "   abcdefghijklmnopqrstuvwx   "), "");
});

test("a Slot name is unique ignoring case and surrounding spaces", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.equal(SlotModel.validateName(slots, "Sit"), "taken");
  assert.equal(SlotModel.validateName(slots, "  sIT "), "taken");
  assert.equal(SlotModel.validateName(slots, "STAND"), "taken");
  assert.equal(SlotModel.validateName(slots, "Sitting"), "");
});

test("a Slot being edited does not clash with itself", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.equal(SlotModel.validateName(slots, "Sit", "Sit"), "");
  assert.equal(SlotModel.validateName(slots, "SIT", "sit"), "");
  assert.equal(SlotModel.validateName(slots, "Stand", "Sit"), "taken");
  assert.equal(SlotModel.validateName(slots, "", "Sit"), "empty");
});

test("adding a Slot saves its trimmed name and Height", () => {
  const added = SlotModel.addSlot([], "  Sit ", 720.5);
  assert.deepEqual(plain(added), [{ name: "Sit", heightMm: 720.5 }]);
});

test("Slots are ordered by Height, lowest first", () => {
  let slots = SlotModel.addSlot([], "Stand", 1100);
  slots = SlotModel.addSlot(slots, "Sit", 720);
  slots = SlotModel.addSlot(slots, "Perch", 900);
  assert.deepEqual(plain(slots), [
    { name: "Sit", heightMm: 720 },
    { name: "Perch", heightMm: 900 },
    { name: "Stand", heightMm: 1100 },
  ]);
});

test("Slots at equal Heights keep the order they were given in", () => {
  const slots = [
    { name: "Stand", heightMm: 1100 },
    { name: "Bravo", heightMm: 800 },
    { name: "Alpha", heightMm: 800 },
    { name: "Sit", heightMm: 720 },
    { name: "Charlie", heightMm: 800 },
  ];
  assert.deepEqual(plain(SlotModel.sortedSlots(slots)).map(slot => slot.name),
    ["Sit", "Bravo", "Alpha", "Charlie", "Stand"]);
  assert.deepEqual(plain(SlotModel.addSlot(slots, "Delta", 800)).map(slot => slot.name),
    ["Sit", "Bravo", "Alpha", "Charlie", "Delta", "Stand"]);
});

test("adding a Slot with an unusable name or Height changes nothing", () => {
  const slots = [{ name: "Sit", heightMm: 720 }];
  const unchanged = [{ name: "Sit", heightMm: 720 }];
  assert.deepEqual(plain(SlotModel.addSlot(slots, "", 900)), unchanged);
  assert.deepEqual(plain(SlotModel.addSlot(slots, "sit", 900)), unchanged);
  assert.deepEqual(plain(SlotModel.addSlot(slots, "abcdefghijklmnopqrstuvwxy", 900)), unchanged);
  assert.deepEqual(plain(SlotModel.addSlot(slots, "Stand", NaN)), unchanged);
  assert.deepEqual(plain(SlotModel.addSlot(slots, "Stand", "1100")), unchanged);
  assert.deepEqual(plain(SlotModel.addSlot(slots, "Stand", undefined)), unchanged);
});

test("a Slot is found by name ignoring case and surrounding spaces", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand up", heightMm: 1100 }];
  assert.deepEqual(plain(SlotModel.findSlot(slots, "Sit")), { name: "Sit", heightMm: 720 });
  assert.deepEqual(plain(SlotModel.findSlot(slots, "  sTAND UP ")), { name: "Stand up", heightMm: 1100 });
  assert.equal(SlotModel.findSlot(slots, "Standup"), null);
  assert.equal(SlotModel.findSlot(slots, ""), null);
  assert.equal(SlotModel.findSlot([], "Sit"), null);
});

test("renaming a Slot leaves its Height alone", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.deepEqual(plain(SlotModel.renameSlot(slots, "sit", "  Work ")), [
    { name: "Work", heightMm: 720 },
    { name: "Stand", heightMm: 1100 },
  ]);
  assert.deepEqual(plain(SlotModel.renameSlot(slots, "Sit", "SIT")), [
    { name: "SIT", heightMm: 720 },
    { name: "Stand", heightMm: 1100 },
  ]);
});

test("renaming a Slot to an unusable name, or an unknown Slot, changes nothing", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  const unchanged = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.deepEqual(plain(SlotModel.renameSlot(slots, "Sit", "stand")), unchanged);
  assert.deepEqual(plain(SlotModel.renameSlot(slots, "Sit", "  ")), unchanged);
  assert.deepEqual(plain(SlotModel.renameSlot(slots, "Perch", "Work")), unchanged);
});

test("setting a Slot's Height keeps its name and re-orders the list", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.deepEqual(plain(SlotModel.setSlotHeight(slots, " SIT", 1200.5)), [
    { name: "Stand", heightMm: 1100 },
    { name: "Sit", heightMm: 1200.5 },
  ]);
});

test("setting an unusable Height, or an unknown Slot's Height, changes nothing", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  const unchanged = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.deepEqual(plain(SlotModel.setSlotHeight(slots, "Sit", Infinity)), unchanged);
  assert.deepEqual(plain(SlotModel.setSlotHeight(slots, "Sit", null)), unchanged);
  assert.deepEqual(plain(SlotModel.setSlotHeight(slots, "Perch", 900)), unchanged);
});

test("deleting a Slot removes only that Slot", () => {
  const slots = [
    { name: "Sit", heightMm: 720 },
    { name: "Perch", heightMm: 900 },
    { name: "Stand", heightMm: 1100 },
  ];
  assert.deepEqual(plain(SlotModel.deleteSlot(slots, " perch ")), [
    { name: "Sit", heightMm: 720 },
    { name: "Stand", heightMm: 1100 },
  ]);
  assert.deepEqual(plain(SlotModel.deleteSlot(slots, "Lie down")), [
    { name: "Sit", heightMm: 720 },
    { name: "Perch", heightMm: 900 },
    { name: "Stand", heightMm: 1100 },
  ]);
  assert.deepEqual(plain(SlotModel.deleteSlot([{ name: "Sit", heightMm: 720 }], "Sit")), []);
});
