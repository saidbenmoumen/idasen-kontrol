const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// Auto move as the Desk store runs it, with a leader that only writes down
// what it is asked to do, a helper that is only told things, and a clock the
// test turns.

function load(file, imports) {
  const source = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8")
    .replace(/^\.pragma library\s*/m, "")
    .replace(/^\.import .*$/gm, "");
  const context = vm.createContext(Object.assign({}, imports));
  vm.runInContext(source, context, { filename: file });
  return context;
}

const MINUTE = 60000;
const plain = value => JSON.parse(JSON.stringify(value));

function fakeLeader() {
  return {
    leading: false,
    sent: [],
    written: [],
    autoWake: null,
    syncFromStore(state) { this.state = plain(state); },
    discover() {},
    startHelper() {},
    stopHelper() {},
    sendHelper(command) { this.sent.push(command); },
    writeState(text) { this.written.push(JSON.parse(text)); },
    backUpState() {},
    connectDesk() {},
    disconnectDesk() {},
    wakeAfter() {},
    cancelWake() {},
    wakeAutoAfter(ms) { this.autoWake = ms; },
    cancelAutoWake() { this.autoWake = null; },
  };
}

const deskFacts = connected => ({ bluetoothOn: true, paired: true, connected, connecting: false, name: "Desk 0936" });

const slots = [
  { name: "Sitting", heightMm: 725 },
  { name: "Perching", heightMm: 950 },
  { name: "Standing", heightMm: 1123.4 },
];
const sitAndStand = [
  { name: "Sitting", enabled: true, minutes: 30 },
  { name: "Standing", enabled: true, minutes: 20 },
];

// A store whose state file held `stored`, with the Desk connected and at
// rest at heightMm.
function connectedStore(stored, heightMm) {
  const SlotModel = load("SlotModel.js");
  const AutoMove = load("AutoMove.js", { SlotModel });
  const store = load("DeskStore.js", { SlotModel, AutoMove, console });
  store.clock = { now: 1700000000000 };
  vm.runInContext("Date.now = function () { return clock.now }", store);
  const leader = fakeLeader();
  store.join(leader);
  store.stateRead(leader, JSON.stringify(stored));
  store.helperSaid(leader, JSON.stringify({ event: "discovery", desk: { address: "AA:BB:CC:DD:EE:FF" } }));
  store.deskChanged(leader, deskFacts(true));
  store.helperSaid(leader, JSON.stringify({ event: "desk" }));
  store.helperSaid(leader, JSON.stringify({ event: "height", height: heightMm, moving: false }));
  leader.sent = [];
  leader.written = [];
  return {
    store,
    leader,
    pass(ms) { store.clock.now += ms; },
    wake() { store.autoWoke(leader); },
  };
}

test("Auto move does not start until two Slots are chosen", () => {
  const one = connectedStore({ slots: [slots[0]], autoMove: [sitAndStand[0]] }, 725);
  assert.equal(one.store.startAuto(), "few-slots");
  const few = connectedStore({ slots, autoMove: [sitAndStand[0]] }, 725);
  assert.equal(few.store.startAuto(), "few-steps");
  assert.deepEqual(few.leader.sent, []);
  assert.equal(few.leader.state.autoOn, false);
  assert.equal(few.leader.autoWake, null);
});

test("Auto move does not start while the Desk cannot be moved", () => {
  const gone = connectedStore({ slots, autoMove: sitAndStand }, 725);
  gone.store.deskChanged(gone.leader, deskFacts(false));
  gone.store.helperExited(gone.leader);
  assert.equal(gone.store.startAuto(), "not-connected");
  assert.equal(gone.leader.state.autoOn, false);

  const leaving = connectedStore({ slots, autoMove: sitAndStand }, 725);
  leaving.store.disconnect();
  assert.equal(leaving.store.startAuto(), "not-connected");
  assert.equal(leaving.leader.state.autoOn, false);
});

test("started at a chosen Slot, the Desk stays there for its Stay", () => {
  const { store, leader } = connectedStore({ slots, autoMove: sitAndStand }, 727);
  const start = store.clock.now;
  assert.equal(store.startAuto(), "");
  assert.deepEqual(leader.sent, []);
  assert.equal(leader.state.autoOn, true);
  assert.equal(leader.state.autoSlot, "Sitting");
  assert.equal(leader.state.autoNextAt, start + 30 * MINUTE);
  assert.equal(leader.autoWake, store.AUTO_CHECK_MS, "the leader looks at the clock within a minute");
});

test("started away from the chosen Slots, the Desk glides to the nearest", () => {
  const { store, leader } = connectedStore({ slots, autoMove: sitAndStand }, 1000);
  assert.equal(store.startAuto(), "");
  assert.deepEqual(leader.sent, ["glide 1123.4"]);
  assert.equal(leader.state.autoSlot, "Standing");
  assert.equal(leader.state.autoNextAt, store.clock.now + 20 * MINUTE);
});

test("each Stay ends with a Glide to the next chosen Slot, round and round", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  desk.store.startAuto();
  desk.pass(10 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, [], "nothing before the Stay is over");
  desk.pass(19.5 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, []);
  assert.equal(desk.leader.autoWake, 0.5 * MINUTE, "the last wait is to the end of the Stay");
  desk.pass(0.5 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, ["glide 1123.4"]);
  assert.equal(desk.leader.state.autoSlot, "Standing");
  assert.equal(desk.leader.state.autoNextAt, desk.store.clock.now + 20 * MINUTE);
  desk.pass(20 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, ["glide 1123.4", "glide 725.0"]);
  assert.equal(desk.leader.state.autoSlot, "Sitting");
});

test("a Stay that ended while the computer slept is over at the next look", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  desk.store.startAuto();
  desk.pass(3 * 60 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, ["glide 1123.4"]);
  assert.equal(desk.leader.state.autoNextAt, desk.store.clock.now + 20 * MINUTE);
});

test("a Glide that could not be sent is tried again shortly", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  desk.store.startAuto();
  desk.store.helperExited(desk.leader);
  desk.pass(30 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, []);
  assert.equal(desk.leader.state.autoOn, true);
  assert.equal(desk.leader.state.autoSlot, "Sitting");
  assert.equal(desk.leader.state.autoNextAt, desk.store.clock.now + desk.store.AUTO_RETRY_MS);
  // The helper is started again, and is ready, before the next try.
  desk.store.woke(desk.leader);
  desk.store.helperSaid(desk.leader, JSON.stringify({ event: "desk" }));
  desk.pass(desk.store.AUTO_RETRY_MS);
  desk.wake();
  assert.deepEqual(desk.leader.sent, ["glide 1123.4"]);
});

test("a Glide to a chosen Slot starts its Stay", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  desk.store.startAuto();
  desk.pass(5 * MINUTE);
  assert.equal(desk.store.glideToSlot("standing"), "");
  assert.equal(desk.leader.state.autoSlot, "Standing");
  assert.equal(desk.leader.state.autoNextAt, desk.store.clock.now + 20 * MINUTE);
});

test("a Glide to a Slot that is not chosen leaves the Stay as it was", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  desk.store.startAuto();
  const nextAt = desk.leader.state.autoNextAt;
  desk.store.glideToSlot("Perching");
  assert.equal(desk.leader.state.autoSlot, "Sitting");
  assert.equal(desk.leader.state.autoNextAt, nextAt);
});

test("a new Stay for the Slot it is at counts from when the Stay began", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  const start = desk.store.clock.now;
  desk.store.startAuto();
  desk.pass(5 * MINUTE);
  assert.equal(desk.store.setAutoMinutes("Sitting", 10), "");
  assert.equal(desk.leader.state.autoNextAt, start + 10 * MINUTE);
  assert.equal(desk.store.setAutoMinutes("Sitting", 3), "unknown-minutes");
  assert.equal(desk.store.setAutoMinutes("Lying", 30), "unknown-slot");
});

test("Auto move ends when fewer than two Slots are left chosen", () => {
  const unchecked = connectedStore({ slots, autoMove: sitAndStand }, 725);
  unchecked.store.startAuto();
  assert.equal(unchecked.store.setAutoEnabled("Standing", false), "");
  assert.equal(unchecked.leader.state.autoOn, false);
  assert.equal(unchecked.leader.state.autoNextAt, 0);
  assert.equal(unchecked.leader.autoWake, null);

  const deleted = connectedStore({ slots, autoMove: sitAndStand }, 725);
  deleted.store.startAuto();
  deleted.store.deleteSlot("Sitting");
  assert.equal(deleted.leader.state.autoOn, false);
  assert.deepEqual(deleted.leader.state.autoMove, [sitAndStand[1]]);
});

test("Auto move keeps going with a renamed Slot", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 725);
  desk.store.startAuto();
  assert.equal(desk.store.editSlot("sitting", "Chair", false), "");
  assert.equal(desk.leader.state.autoOn, true);
  assert.equal(desk.leader.state.autoSlot, "Chair");
  assert.deepEqual(desk.leader.state.autoMove, [{ name: "Chair", enabled: true, minutes: 30 }, sitAndStand[1]]);
});

test("Auto move ends with Disconnect, and when the Desk goes away", () => {
  const switched = connectedStore({ slots, autoMove: sitAndStand }, 725);
  switched.store.startAuto();
  switched.store.disconnect();
  assert.equal(switched.leader.state.autoOn, false);
  assert.equal(switched.leader.autoWake, null);

  const dropped = connectedStore({ slots, autoMove: sitAndStand }, 725);
  dropped.store.startAuto();
  dropped.store.deskChanged(dropped.leader, deskFacts(false));
  assert.equal(dropped.leader.state.autoOn, false);
  dropped.store.deskChanged(dropped.leader, deskFacts(true));
  assert.equal(dropped.leader.state.autoOn, false, "and is not taken up again when it comes back");
});

test("turning Auto move off leaves the Desk where it is", () => {
  const desk = connectedStore({ slots, autoMove: sitAndStand }, 1000);
  desk.store.startAuto();
  assert.equal(desk.store.stopAuto(), "");
  assert.deepEqual(desk.leader.sent, ["glide 1123.4"]);
  assert.equal(desk.leader.state.autoOn, false);
  desk.pass(60 * MINUTE);
  desk.wake();
  assert.deepEqual(desk.leader.sent, ["glide 1123.4"]);
});

test("the settings are saved with the Slots, and Auto move being on is not", () => {
  const desk = connectedStore({ slots }, 725);
  desk.store.setAutoEnabled("Sitting", true);
  desk.store.setAutoEnabled("standing", true);
  desk.store.setAutoMinutes("Standing", 20);
  desk.store.startAuto();
  const saved = desk.leader.written[desk.leader.written.length - 1];
  assert.deepEqual(saved.autoMove, sitAndStand);
  assert.deepEqual(saved.slots, slots);
  assert.equal("autoOn" in saved, false);

  const again = connectedStore(saved, 725);
  assert.deepEqual(again.leader.state.autoMove, sitAndStand);
  assert.equal(again.leader.state.autoOn, false);
});

test("a state file from before Auto move reads as none chosen", () => {
  const desk = connectedStore({ version: 1, stayDisconnected: false, slots }, 725);
  assert.deepEqual(desk.leader.state.autoMove, []);
  assert.equal(desk.store.startAuto(), "few-steps");
});
