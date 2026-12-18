const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// A library file as the shell would load it, with the libraries it imports
// handed in under the names it imports them as.
function load(file, imports) {
  const source = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8")
    .replace(/^\.pragma library\s*/m, "")
    .replace(/^\.import .*$/gm, "");
  const context = vm.createContext(Object.assign({}, imports));
  vm.runInContext(source, context, { filename: file });
  return context;
}

const SlotModel = load("SlotModel.js");
const AutoMove = load("AutoMove.js", { SlotModel });

const plain = value => JSON.parse(JSON.stringify(value));

const slots = [
  { name: "Sitting", heightMm: 725 },
  { name: "Perching", heightMm: 950 },
  { name: "Standing", heightMm: 1123.4 },
];
const sitAndStand = [
  { name: "Sitting", enabled: true, minutes: 30 },
  { name: "Standing", enabled: true, minutes: 20 },
];

test("a Stay is whole minutes from 5 to 240", () => {
  [5, 6, 30, 240].forEach(minutes => assert.equal(AutoMove.isMinutes(minutes), true, String(minutes)));
  [4, 241, 0, -5, 30.5, NaN, Infinity, "30", null, undefined].forEach(minutes =>
    assert.equal(AutoMove.isMinutes(minutes), false, String(minutes)));
});

test("a Slot without settings is not chosen and has the default Stay", () => {
  assert.deepEqual(plain(AutoMove.settingFor([], "Sitting")), { enabled: false, minutes: 30 });
  assert.deepEqual(plain(AutoMove.settingFor(sitAndStand, " standing ")), { enabled: true, minutes: 20 });
});

test("a Slot is chosen, and given a Stay, by its name in any case", () => {
  let settings = AutoMove.setEnabled([], slots, " sitting", true);
  assert.deepEqual(plain(settings), [{ name: "Sitting", enabled: true, minutes: 30 }]);
  settings = AutoMove.setMinutes(settings, slots, "SITTING", 45);
  assert.deepEqual(plain(settings), [{ name: "Sitting", enabled: true, minutes: 45 }]);
  settings = AutoMove.setMinutes(settings, slots, "Perching", 10);
  assert.deepEqual(plain(settings), [
    { name: "Sitting", enabled: true, minutes: 45 },
    { name: "Perching", enabled: false, minutes: 10 },
  ]);
  settings = AutoMove.setEnabled(settings, slots, "Sitting", false);
  assert.deepEqual(plain(AutoMove.settingFor(settings, "Sitting")), { enabled: false, minutes: 45 });
});

test("only a Slot there is gets settings, and only usable ones", () => {
  assert.deepEqual(plain(AutoMove.setEnabled([], slots, "Lying", true)), []);
  assert.deepEqual(plain(AutoMove.setEnabled([], slots, "Sitting", "yes")), []);
  [4, 241, 12.5, NaN, "30", null].forEach(minutes =>
    assert.deepEqual(plain(AutoMove.setMinutes(sitAndStand, slots, "Sitting", minutes)), sitAndStand, String(minutes)));
});

test("the Stay steps by 5 minutes, onto the next multiple, within the limits", () => {
  assert.equal(AutoMove.stepMinutes(30, 1), 35);
  assert.equal(AutoMove.stepMinutes(30, -1), 25);
  assert.equal(AutoMove.stepMinutes(42, 1), 45);
  assert.equal(AutoMove.stepMinutes(42, -1), 40);
  assert.equal(AutoMove.stepMinutes(5, -1), 5);
  assert.equal(AutoMove.stepMinutes(6, -1), 5);
  assert.equal(AutoMove.stepMinutes(240, 1), 240);
  assert.equal(AutoMove.stepMinutes(238, 1), 240);
  assert.equal(AutoMove.stepMinutes(NaN, 1), 35);
});

test("the steps are the chosen Slots, lowest first, with their Stays", () => {
  const settings = [
    { name: "Standing", enabled: true, minutes: 20 },
    { name: "Perching", enabled: false, minutes: 10 },
    { name: "Sitting", enabled: true, minutes: 30 },
  ];
  assert.deepEqual(plain(AutoMove.steps(settings, slots)), [
    { name: "Sitting", heightMm: 725, minutes: 30 },
    { name: "Standing", heightMm: 1123.4, minutes: 20 },
  ]);
  assert.deepEqual(plain(AutoMove.steps([], slots)), []);
});

test("Auto move needs two Slots, and two of them chosen", () => {
  assert.equal(AutoMove.problem([], []), "few-slots");
  assert.equal(AutoMove.problem([{ name: "Sitting", enabled: true, minutes: 30 }], [slots[0]]), "few-slots");
  assert.equal(AutoMove.problem([], slots), "few-steps");
  assert.equal(AutoMove.problem([{ name: "Sitting", enabled: true, minutes: 30 }], slots), "few-steps");
  assert.equal(AutoMove.problem(sitAndStand, slots), "");
});

test("Auto move begins at the chosen Slot the Desk is at", () => {
  const steps = AutoMove.steps(sitAndStand, slots);
  assert.deepEqual(plain(AutoMove.firstStep(steps, 725)),
    { step: { name: "Sitting", heightMm: 725, minutes: 30 }, there: true });
  assert.deepEqual(plain(AutoMove.firstStep(steps, 1120)),
    { step: { name: "Standing", heightMm: 1123.4, minutes: 20 }, there: true });
});

test("away from the chosen Slots, Auto move begins by gliding to the nearest", () => {
  const steps = AutoMove.steps(sitAndStand, slots);
  assert.deepEqual(plain(AutoMove.firstStep(steps, 900)),
    { step: { name: "Sitting", heightMm: 725, minutes: 30 }, there: false });
  // At Perching, which is not chosen.
  assert.deepEqual(plain(AutoMove.firstStep(steps, 950)),
    { step: { name: "Standing", heightMm: 1123.4, minutes: 20 }, there: false });
  assert.deepEqual(plain(AutoMove.firstStep(steps, 924.2)).step.name, "Sitting", "the lower of two as near");
  assert.equal(AutoMove.firstStep([], 725), null);
});

test("the next step follows the Slot, and the lowest follows the highest", () => {
  const settings = [
    { name: "Sitting", enabled: true, minutes: 30 },
    { name: "Perching", enabled: true, minutes: 10 },
    { name: "Standing", enabled: true, minutes: 20 },
  ];
  const steps = AutoMove.steps(settings, slots);
  assert.equal(AutoMove.nextStep(steps, slots, "Sitting").name, "Perching");
  assert.equal(AutoMove.nextStep(steps, slots, "perching").name, "Standing");
  assert.equal(AutoMove.nextStep(steps, slots, "Standing").name, "Sitting");
});

test("after a Slot that is not chosen comes the next chosen one above it", () => {
  const steps = AutoMove.steps(sitAndStand, slots);
  assert.equal(AutoMove.nextStep(steps, slots, "Perching").name, "Standing");
  assert.equal(AutoMove.nextStep(steps, slots, "Sitting").name, "Standing");
  assert.equal(AutoMove.nextStep(steps, slots, "Standing").name, "Sitting");
  assert.equal(AutoMove.nextStep(steps, slots, "Gone").name, "Sitting");
  assert.equal(AutoMove.nextStep([], slots, "Sitting"), null);
});

test("the settings follow a renamed Slot, and go with a deleted one", () => {
  assert.deepEqual(plain(AutoMove.renameSlot(sitAndStand, "sitting", "  Chair ")), [
    { name: "Chair", enabled: true, minutes: 30 },
    { name: "Standing", enabled: true, minutes: 20 },
  ]);
  assert.deepEqual(plain(AutoMove.renameSlot(sitAndStand, "Lying", "Chair")), sitAndStand);
  assert.deepEqual(plain(AutoMove.deleteSlot(sitAndStand, "STANDING")), [sitAndStand[0]]);
  assert.deepEqual(plain(AutoMove.deleteSlot(sitAndStand, "Lying")), sitAndStand);
});

test("a rename onto a name left behind replaces what was left", () => {
  const settings = [
    { name: "Old", enabled: true, minutes: 15 },
    { name: "Sitting", enabled: true, minutes: 30 },
  ];
  assert.deepEqual(plain(AutoMove.renameSlot(settings, "Sitting", "old")), [{ name: "old", enabled: true, minutes: 30 }]);
});

test("the settings are stored as a list and read back", () => {
  const stored = JSON.parse(JSON.stringify(AutoMove.settingsToStored(sitAndStand)));
  assert.deepEqual(stored, sitAndStand);
  assert.deepEqual(plain(AutoMove.settingsFromStored(stored, slots)), sitAndStand);
});

test("what is not a setting is read as none", () => {
  [undefined, null, "", "[]", 42, {}, { name: "Sitting", enabled: true, minutes: 30 }].forEach(stored =>
    assert.deepEqual(plain(AutoMove.settingsFromStored(stored, slots)), [], JSON.stringify(stored)));
  const stored = [
    null,
    7,
    "Sitting",
    { enabled: true, minutes: 30 },
    { name: 12, enabled: true, minutes: 30 },
    { name: "Lying", enabled: true, minutes: 30 },
    { name: " sitting ", enabled: "true", minutes: 4 },
    { name: "Sitting", enabled: true, minutes: 50 },
    { name: "Standing", enabled: true, minutes: "20" },
    { name: "Perching", enabled: true, minutes: 1e9 },
  ];
  assert.deepEqual(plain(AutoMove.settingsFromStored(stored, slots)), [
    { name: "Sitting", enabled: false, minutes: 30 },
    { name: "Standing", enabled: true, minutes: 30 },
    { name: "Perching", enabled: true, minutes: 30 },
  ]);
});

test("no operation changes the settings or the Slots it was given", () => {
  const givenSettings = () => JSON.parse(JSON.stringify(sitAndStand));
  const givenSlots = () => JSON.parse(JSON.stringify(slots));
  const operations = [
    (settings, slots) => AutoMove.setEnabled(settings, slots, "Perching", true),
    (settings, slots) => AutoMove.setEnabled(settings, slots, "Sitting", false),
    (settings, slots) => AutoMove.setMinutes(settings, slots, "Sitting", 60),
    (settings, slots) => AutoMove.setMinutes(settings, slots, "Sitting", 1),
    (settings) => AutoMove.renameSlot(settings, "Sitting", "Chair"),
    (settings) => AutoMove.deleteSlot(settings, "Sitting"),
    (settings) => AutoMove.settingsToStored(settings),
    (settings, slots) => AutoMove.settingsFromStored(settings, slots),
    (settings, slots) => AutoMove.steps(settings, slots),
    (settings, slots) => [AutoMove.firstStep(AutoMove.steps(settings, slots), 900).step],
    (settings, slots) => [AutoMove.nextStep(AutoMove.steps(settings, slots), slots, "Sitting")],
  ];
  operations.forEach((operation, index) => {
    const settings = givenSettings();
    const slotList = givenSlots();
    const result = operation(settings, slotList);
    assert.notEqual(result, settings, "operation " + index + " returned the settings it was given");
    result.forEach(entry => { entry.name = "changed"; entry.minutes = -1; entry.heightMm = -1; });
    assert.deepEqual(settings, givenSettings(), "operation " + index + " changed the settings");
    assert.deepEqual(slotList, givenSlots(), "operation " + index + " changed the Slots");
  });
});
