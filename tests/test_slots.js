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

test("a Height is from the floor up to 3 metres, and nothing else is saved", () => {
  const slots = [{ name: "Sit", heightMm: 720 }];
  const unchanged = [{ name: "Sit", heightMm: 720 }];
  assert.deepEqual(plain(SlotModel.addSlot(slots, "Top", 3000)),
    [{ name: "Sit", heightMm: 720 }, { name: "Top", heightMm: 3000 }]);
  [3000.1, 1e21, 1e308, -0.1, -1e308].forEach(heightMm => {
    assert.deepEqual(plain(SlotModel.addSlot(slots, "Stand", heightMm)), unchanged, String(heightMm));
    assert.deepEqual(plain(SlotModel.setSlotHeight(slots, "Sit", heightMm)), unchanged, String(heightMm));
    assert.deepEqual(plain(SlotModel.slotsFromStored([{ name: "Stand", heightMm }])), [], String(heightMm));
  });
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

test("the current Slot is the one at the live Height", () => {
  const slots = [{ name: "Sit", heightMm: 720 }, { name: "Stand", heightMm: 1100 }];
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 1100)), { name: "Stand", heightMm: 1100 });
  assert.equal(SlotModel.currentSlot(slots, 900), null);
  assert.equal(SlotModel.currentSlot([], 900), null);
});

test("the current Slot matches up to exactly 5 mm away and no further", () => {
  const slots = [{ name: "Perch", heightMm: 900 }];
  const perch = { name: "Perch", heightMm: 900 };
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 903)), perch);
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 905)), perch);
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 895)), perch);
  assert.equal(SlotModel.currentSlot(slots, 905.1), null);
  assert.equal(SlotModel.currentSlot(slots, 894.9), null);
});

test("the current Slot is the nearest when several are within 5 mm", () => {
  const slots = [
    { name: "Low", heightMm: 896 },
    { name: "Mid", heightMm: 901 },
    { name: "High", heightMm: 904 },
  ];
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 900)), { name: "Mid", heightMm: 901 });
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 903)), { name: "High", heightMm: 904 });
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 898)), { name: "Low", heightMm: 896 });
});

test("the lower Slot is current when two are equally near", () => {
  const slots = [{ name: "Low", heightMm: 898 }, { name: "High", heightMm: 902 }];
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 900)), { name: "Low", heightMm: 898 });
  const unordered = [{ name: "High", heightMm: 902 }, { name: "Low", heightMm: 898 }];
  assert.deepEqual(plain(SlotModel.currentSlot(unordered, 900)), { name: "Low", heightMm: 898 });
});

test("the 5 mm boundary holds at the Desk's 0.1 mm resolution", () => {
  // 1024.4 - 1019.4 is 5.000000000000114 in floating point.
  const slots = [{ name: "Stand", heightMm: 1019.4 }];
  const stand = { name: "Stand", heightMm: 1019.4 };
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 1024.4)), stand);
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 1014.4)), stand);
  assert.equal(SlotModel.currentSlot(slots, 1024.5), null);
  assert.equal(SlotModel.currentSlot(slots, 1014.3), null);
});

test("there is no current Slot while the live Height is unknown", () => {
  const slots = [{ name: "Sit", heightMm: 720 }];
  assert.equal(SlotModel.currentSlot(slots, undefined), null);
  assert.equal(SlotModel.currentSlot(slots, null), null);
  assert.equal(SlotModel.currentSlot(slots, NaN), null);
});

test("the stored form is a JSON array of name and Height in millimetres", () => {
  const slots = [
    { name: "Stand", heightMm: 1100.5, highlighted: true },
    { name: "Sit", heightMm: 720 },
  ];
  assert.equal(JSON.stringify(SlotModel.slotsToStored(slots)),
    '[{"name":"Sit","heightMm":720},{"name":"Stand","heightMm":1100.5}]');
  assert.equal(JSON.stringify(SlotModel.slotsToStored([])), "[]");
});

test("stored Slots are read back, lowest first", () => {
  const stored = JSON.parse('[{"name":"Stand","heightMm":1100.5},{"name":"Sit","heightMm":720}]');
  assert.deepEqual(plain(SlotModel.slotsFromStored(stored)), [
    { name: "Sit", heightMm: 720 },
    { name: "Stand", heightMm: 1100.5 },
  ]);
});

test("missing or malformed stored data reads as no Slots", () => {
  [undefined, null, "", "not json", "{", 42, true, {}, { name: "Sit", heightMm: 720 }, "null", "7"]
    .forEach(stored => {
      assert.deepEqual(plain(SlotModel.slotsFromStored(stored)), [], JSON.stringify(stored));
    });
});

test("partly bad stored data yields only the valid Slots", () => {
  const stored = [
    { name: "Stand", heightMm: 1100 },
    null,
    "Sit",
    7,
    [],
    {},
    { name: "No height" },
    { heightMm: 800 },
    { name: "", heightMm: 800 },
    { name: "   ", heightMm: 800 },
    { name: 12, heightMm: 800 },
    { name: "abcdefghijklmnopqrstuvwxy", heightMm: 800 },
    { name: "Text height", heightMm: "800" },
    { name: "Null height", heightMm: null },
    { name: "  Sit ", heightMm: 720, extra: true },
    { name: "STAND", heightMm: 1000 },
  ];
  assert.deepEqual(plain(SlotModel.slotsFromStored(stored)), [
    { name: "Sit", heightMm: 720 },
    { name: "Stand", heightMm: 1100 },
  ]);
});

test("a Height is shown in whole centimetres, the nearest", () => {
  assert.equal(SlotModel.centimetres(1120), 112);
  assert.equal(SlotModel.centimetres(1123.4), 112);
  assert.equal(SlotModel.centimetres(1124.9), 112);
  assert.equal(SlotModel.centimetres(1125), 113);
  assert.equal(SlotModel.centimetres(698.7), 70);
  assert.equal(SlotModel.centimetres(625), 63);
  assert.equal(SlotModel.centimetres(0), 0);
});

test("a Slot at the lowest Height behaves like any other", () => {
  // 625 mm is the Desk's base height, offset 0. The 0 mm Slot guards against
  // the old app's bug of reading a zero as "empty".
  let slots = SlotModel.addSlot([{ name: "Stand", heightMm: 1100 }], "Lowest", 625);
  slots = SlotModel.addSlot(slots, "Floor", 0);
  const lowest = { name: "Lowest", heightMm: 625 };
  const floor = { name: "Floor", heightMm: 0 };
  assert.deepEqual(plain(slots), [floor, lowest, { name: "Stand", heightMm: 1100 }]);
  assert.deepEqual(plain(SlotModel.findSlot(slots, "lowest")), lowest);
  assert.deepEqual(plain(SlotModel.findSlot(slots, "floor")), floor);
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 625)), lowest);
  assert.deepEqual(plain(SlotModel.currentSlot(slots, 0)), floor);
  assert.equal(SlotModel.validateName(slots, "Floor"), "taken");

  const reread = SlotModel.slotsFromStored(JSON.parse(JSON.stringify(SlotModel.slotsToStored(slots))));
  assert.deepEqual(plain(reread), [floor, lowest, { name: "Stand", heightMm: 1100 }]);
  assert.deepEqual(plain(SlotModel.setSlotHeight(slots, "Stand", 0)).map(slot => slot.name),
    ["Floor", "Stand", "Lowest"]);
  assert.deepEqual(plain(SlotModel.renameSlot(slots, "Floor", "Ground"))[0], { name: "Ground", heightMm: 0 });
  assert.deepEqual(plain(SlotModel.deleteSlot(slots, "Floor")), [lowest, { name: "Stand", heightMm: 1100 }]);
});

test("no operation changes the list or the Slots it was given", () => {
  const given = () => [{ name: "Stand", heightMm: 1100 }, { name: "Sit", heightMm: 720 }];
  const operations = [
    slots => SlotModel.sortedSlots(slots),
    slots => SlotModel.addSlot(slots, "Perch", 900),
    slots => SlotModel.addSlot(slots, "sit", 900),
    slots => SlotModel.renameSlot(slots, "Sit", "Work"),
    slots => SlotModel.renameSlot(slots, "Sit", "Stand"),
    slots => SlotModel.setSlotHeight(slots, "Sit", 1200),
    slots => SlotModel.setSlotHeight(slots, "Nowhere", 1200),
    slots => SlotModel.deleteSlot(slots, "Sit"),
    slots => SlotModel.deleteSlot(slots, "Nowhere"),
    slots => SlotModel.slotsFromStored(slots),
    slots => SlotModel.slotsToStored(slots),
    slots => [SlotModel.findSlot(slots, "Sit")],
    slots => [SlotModel.currentSlot(slots, 720)],
  ];
  operations.forEach((operation, index) => {
    const slots = given();
    const result = operation(slots);
    assert.notEqual(result, slots, "operation " + index + " returned the list it was given");
    result.forEach(slot => { slot.name = "changed"; slot.heightMm = -1; });
    assert.deepEqual(slots, given(), "operation " + index + " changed its input");
  });
});
