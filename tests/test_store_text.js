const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// Only the store's pure text functions are tested here: what it does with
// text it did not write, before the tooltip, the panel or a notification
// shows it. All of those show plain text, so markup is left as it is.
const source = fs.readFileSync(path.resolve(__dirname, "..", "DeskStore.js"), "utf8")
  .replace(/^\.pragma library\s*/m, "")
  .replace(/^\.import .*$/gm, "");
const DeskStore = vm.createContext({});
vm.runInContext(source, DeskStore, { filename: "DeskStore.js" });

const plain = value => JSON.parse(JSON.stringify(value));

test("markup-shaped text is kept as it was written", () => {
  [
    "<b>Desk</b>",
    "<img src=\"https://example.invalid/tracker\">",
    "<a href=\"file:///etc/passwd\">Desk</a>",
    "&lt;script&gt;alert(1)&lt;/script&gt;",
    "Desk &amp; chair",
    "%1 %2",
  ].forEach(text => assert.equal(DeskStore.cleanText(text), text));
});

test("line breaks and control characters become one space", () => {
  assert.equal(DeskStore.cleanText("Desk\n0936"), "Desk 0936");
  assert.equal(DeskStore.cleanText("Desk\r\n\t0936"), "Desk 0936");
  assert.equal(DeskStore.cleanText("a\u0000b\u001fc\u007fd"), "a b c d");
  assert.equal(DeskStore.cleanText("\u001b[31mDesk"), "[31mDesk");
  assert.equal(DeskStore.cleanText("<b>\nDesk\n</b>"), "<b> Desk </b>");
});

test("space around the text is dropped, with what became space", () => {
  assert.equal(DeskStore.cleanText("  Desk 0936  "), "Desk 0936");
  assert.equal(DeskStore.cleanText("\n\nDesk\n\n"), "Desk");
  assert.equal(DeskStore.cleanText(" \n\t "), "");
});

test("text is cut to 64 characters", () => {
  const exactly = "x".repeat(64);
  assert.equal(DeskStore.cleanText(exactly), exactly);
  assert.equal(DeskStore.cleanText(exactly + "y"), exactly);
  assert.equal(DeskStore.cleanText("<b>" + "x".repeat(1000)).length, 64);
  assert.equal(DeskStore.cleanText("   " + exactly + "   "), exactly);
});

test("what is not text is made text", () => {
  assert.equal(DeskStore.cleanText(undefined), "");
  assert.equal(DeskStore.cleanText(null), "");
  assert.equal(DeskStore.cleanText(""), "");
  assert.equal(DeskStore.cleanText(0), "0");
  assert.equal(DeskStore.cleanText(936), "936");
  assert.equal(DeskStore.cleanText(false), "false");
  assert.equal(DeskStore.cleanText(["Desk", "0936"]), "Desk,0936");
  assert.equal(DeskStore.cleanText({ name: "Desk" }), "[object Object]");
});

test("package names are passed on as they are", () => {
  assert.deepEqual(plain(DeskStore.cleanPackages(["python-dbus", "python-gobject"])),
    ["python-dbus", "python-gobject"]);
  assert.deepEqual(plain(DeskStore.cleanPackages(["gtk4", "lib32-glibc", "libstdc++", "python3.14", "r8168-dkms@1"])),
    ["gtk4", "lib32-glibc", "libstdc++", "python3.14", "r8168-dkms@1"]);
});

test("a name that would not be a package in a command to type is dropped", () => {
  const hostile = [
    "python-gobject; rm -rf ~",
    "$(id)",
    "`id`",
    "${HOME}",
    "a|b",
    "a&b",
    "a>b",
    "a<b",
    "a*",
    "a\\b",
    "a/b",
    "../etc",
    "it's",
    "\"quoted\"",
    "python dbus",
    " python-dbus",
    "python-dbus ",
    "python-dbus\n",
    "python-dbus\nrm",
    "-rf",
    "--noconfirm",
    "-",
    ".hidden",
    "Python-DBus",
    "<b>python-dbus</b>",
    "",
  ];
  assert.deepEqual(plain(DeskStore.cleanPackages(hostile)), []);
  assert.deepEqual(plain(DeskStore.cleanPackages(["$(id)", "python-dbus", "-rf", "python-gobject", "a b"])),
    ["python-dbus", "python-gobject"]);
});

test("a package name that is not text is dropped", () => {
  assert.deepEqual(plain(DeskStore.cleanPackages([7, null, undefined, true, {}, ["python-dbus"], "python-dbus"])),
    ["python-dbus"]);
});

test("a package name is at most 64 characters, and there are at most 8", () => {
  const longest = "p".repeat(64);
  assert.deepEqual(plain(DeskStore.cleanPackages([longest, longest + "p"])), [longest]);
  const many = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
  assert.deepEqual(plain(DeskStore.cleanPackages(many)), ["a", "b", "c", "d", "e", "f", "g", "h"]);
  assert.deepEqual(plain(DeskStore.cleanPackages(["$(id)", "-x"].concat(many))), ["a", "b", "c", "d", "e", "f", "g", "h"]);
});

test("packages that are not a list are no packages", () => {
  [undefined, null, "python-dbus", 7, {}, { 0: "python-dbus", length: 1 }].forEach(packages => {
    assert.deepEqual(plain(DeskStore.cleanPackages(packages)), [], JSON.stringify(packages));
  });
});

test("a translated string is filled with its values", () => {
  assert.equal(DeskStore.fillText("%2 · %1 cm", ["112", "Desk 0936"]), "Desk 0936 · 112 cm");
  assert.equal(DeskStore.fillText("No slot named “%1”", ["sit"]), "No slot named “sit”");
  assert.equal(DeskStore.fillText("Desk not connected", []), "Desk not connected");
});

test("a value shaped like markup or a placeholder is filled in as it is", () => {
  assert.equal(DeskStore.fillText("%2 · %1 cm", ["112", "%1 <b>%2</b>"]), "%1 <b>%2</b> · 112 cm");
  assert.equal(DeskStore.fillText("No slot named “%1”", ["<img src=\"https://example.invalid/t\"> %1 $& $1"]),
    "No slot named “<img src=\"https://example.invalid/t\"> %1 $& $1”");
});

test("a placeholder with no value is left alone", () => {
  assert.equal(DeskStore.fillText("%2 · %1 cm", ["112"]), "%2 · 112 cm");
  assert.equal(DeskStore.fillText("100% of %1", ["it"]), "100% of it");
});
