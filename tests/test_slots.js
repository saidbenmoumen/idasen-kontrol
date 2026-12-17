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
  const slots = [{ name: "Sit", height: 720 }, { name: "Stand", height: 1100 }];
  assert.equal(SlotModel.validateName(slots, "Sit"), "taken");
  assert.equal(SlotModel.validateName(slots, "  sIT "), "taken");
  assert.equal(SlotModel.validateName(slots, "STAND"), "taken");
  assert.equal(SlotModel.validateName(slots, "Sitting"), "");
});

test("a Slot being edited does not clash with itself", () => {
  const slots = [{ name: "Sit", height: 720 }, { name: "Stand", height: 1100 }];
  assert.equal(SlotModel.validateName(slots, "Sit", "Sit"), "");
  assert.equal(SlotModel.validateName(slots, "SIT", "sit"), "");
  assert.equal(SlotModel.validateName(slots, "Stand", "Sit"), "taken");
  assert.equal(SlotModel.validateName(slots, "", "Sit"), "empty");
});
