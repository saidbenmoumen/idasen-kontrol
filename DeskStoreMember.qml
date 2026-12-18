import QtQuick
import Quickshell
import Quickshell.Bluetooth
import Quickshell.Io
import "DeskStore.js" as DeskStore

// One copy of the widget's place in the Desk store. It mirrors the store's
// state as properties, and while it leads it is the store's hands: it runs
// the helper, reads and writes the state file and talks to Bluetooth.
Item {
  id: member

  // Off, the member stays out of the store and touches nothing.
  property bool live: false
  // Set by the store.
  property bool leading: false

  // The store's state. Heights are millimetres; heightMm is 0 while unknown.
  property string deskAddress: ""
  property bool deskPaired: false
  property bool deskConnected: false
  property bool deskConnecting: false
  // Set by Disconnect, and kept until Connect.
  property bool stayDisconnected: false
  property string deskName: ""
  property real heightMm: 0
  property bool deskMoving: false
  // "", "started", "arrived", "cancelled" or "stalled".
  property string glideState: ""
  property real glideTargetMm: 0
  // [{ name, heightMm }], lowest first.
  property var slots: []
  // "", or the reason of the error that last ended the helper. It is
  // forgotten when the Desk connects or disconnects, except for
  // "missing-binding", which stays, with the packages to install.
  property string helperError: ""
  property var missingPackages: []
  // Auto move's settings, [{ name, enabled, minutes }]; then, while it is
  // on, the Slot it is at and when it goes on, in milliseconds since the
  // epoch.
  property var autoMove: []
  property bool autoOn: false
  property string autoSlot: ""
  property real autoNextAt: 0

  // The helper runs under the system interpreter: a version manager may put
  // a python3 without the D-Bus bindings first on the PATH.
  property var helperCommand: ["/usr/bin/python3", localPath(Qt.resolvedUrl("helper/desk_helper.py"))]
  // Named after the plugin, and outside its folder, where a write would
  // reload it.
  property string stateDirectory: (Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state")
    + "/omarchy/saidbenmoumen.idasen-kontrol"
  property var devices: leading && Bluetooth.devices ? Bluetooth.devices.values : []
  property bool bluetoothOn: leading && Bluetooth.defaultAdapter ? Bluetooth.defaultAdapter.enabled : false

  readonly property var desk: {
    var address = deskAddress.toLowerCase()
    for (var i = 0; address !== "" && i < devices.length; i++)
      if (devices[i] && String(devices[i].address).toLowerCase() === address) return devices[i]
    return null
  }
  readonly property var deskFacts: ({
    bluetoothOn: bluetoothOn,
    paired: desk !== null && desk.paired,
    connected: desk !== null && desk.connected,
    connecting: desk !== null && desk.state === BluetoothDeviceState.Connecting,
    name: desk !== null ? desk.name : ""
  })
  readonly property string pairedAddresses: {
    var addresses = []
    for (var i = 0; i < devices.length; i++)
      if (devices[i] && devices[i].paired) addresses.push(String(devices[i].address))
    return addresses.sort().join(" ")
  }

  // Reported once things have settled: the store answers a report by acting
  // on the Desk, which changes the facts again.
  onDeskFactsChanged: Qt.callLater(reportDesk)
  onPairedAddressesChanged: DeskStore.pairedDevicesChanged(member)
  onLeadingChanged: {
    if (leading) {
      Qt.callLater(reportDesk)
      return
    }
    wake.stop()
    autoWake.stop()
    discoverSoon.stop()
    discovery.running = false
    serve.running = false
  }

  // Joining waits for the member to be complete, as a leader is put to work
  // at once.
  property bool complete: false
  onLiveChanged: {
    if (!complete) return
    if (live) DeskStore.join(member)
    else DeskStore.leave(member)
  }
  Component.onCompleted: {
    complete = true
    if (live) DeskStore.join(member)
  }
  Component.onDestruction: DeskStore.leave(member)

  function localPath(url) {
    return decodeURIComponent(String(url).replace(/^file:\/\//, ""))
  }

  function reportDesk() { DeskStore.deskChanged(member, deskFacts) }

  // The store's actions, for the panel and the shell commands. They are asked
  // for here and not from DeskStore.js: the shell loads a plugin's entry file
  // and the files it uses under different addresses, so the entry file's
  // import of DeskStore.js is another, empty store.
  function connect() { return DeskStore.connect() }
  function disconnect() { return DeskStore.disconnect() }
  function hold(direction) { return DeskStore.hold(direction) }
  function release() { return DeskStore.release() }
  function nudge(direction) { return DeskStore.nudge(direction) }
  function stop() { return DeskStore.stop() }
  function glideToSlot(name) { return DeskStore.glideToSlot(name) }
  function addSlot(name) { return DeskStore.addSlot(name) }
  function editSlot(name, newName, useCurrentHeight) { return DeskStore.editSlot(name, newName, useCurrentHeight) }
  function deleteSlot(name) { return DeskStore.deleteSlot(name) }
  function setAutoEnabled(name, enabled) { return DeskStore.setAutoEnabled(name, enabled) }
  function setAutoMinutes(name, minutes) { return DeskStore.setAutoMinutes(name, minutes) }
  function startAuto() { return DeskStore.startAuto() }
  function stopAuto() { return DeskStore.stopAuto() }

  function syncFromStore(state) {
    deskAddress = state.deskAddress
    deskPaired = state.deskPaired
    deskConnected = state.deskConnected
    deskConnecting = state.deskConnecting
    stayDisconnected = state.stayDisconnected
    deskName = state.deskName
    heightMm = state.heightMm
    deskMoving = state.deskMoving
    glideState = state.glideState
    glideTargetMm = state.glideTargetMm
    // The lists are replaced when they change, never edited, so the same list
    // is no news to the views bound to it.
    if (slots !== state.slots) slots = state.slots
    helperError = state.helperError
    if (missingPackages !== state.missingPackages) missingPackages = state.missingPackages
    if (autoMove !== state.autoMove) autoMove = state.autoMove
    autoOn = state.autoOn
    autoSlot = state.autoSlot
    autoNextAt = state.autoNextAt
  }

  // What the store asks of its leader.

  function discover() { discoverSoon.restart() }

  function startHelper(address) {
    serve.command = helperCommand.concat(["serve", address])
    serve.running = true
  }

  // The helper stops the Desk before it goes.
  function stopHelper() { serve.running = false }

  function sendHelper(command) {
    if (serve.running) serve.write(command + "\n")
  }

  function writeState(text) { stateFile.setText(text) }

  // Keeps what an unreadable state file held, for its owner to mend.
  function backUpState(text) { stateBackup.setText(text) }

  function connectDesk() {
    if (desk) desk.connect()
  }

  function disconnectDesk() {
    if (desk) desk.disconnect()
  }

  function wakeAfter(ms) {
    wake.interval = ms
    wake.restart()
  }

  function cancelWake() { wake.stop() }

  function wakeAutoAfter(ms) {
    autoWake.interval = ms
    autoWake.restart()
  }

  function cancelAutoWake() { autoWake.stop() }

  Timer {
    id: wake
    onTriggered: DeskStore.woke(member)
  }

  Timer {
    id: autoWake
    onTriggered: DeskStore.autoWoke(member)
  }

  // Devices come and go in bursts, at start above all.
  Timer {
    id: discoverSoon
    interval: 200
    onTriggered: {
      if (discovery.running) restart()
      else discovery.running = true
    }
  }

  Process {
    id: discovery
    command: member.helperCommand.concat(["discover"])
    stdout: SplitParser { onRead: function(line) { DeskStore.helperSaid(member, line) } }
    stderr: SplitParser { onRead: function(line) { console.warn("idasen-kontrol helper: " + line) } }
  }

  Process {
    id: serve
    stdinEnabled: true
    stdout: SplitParser { onRead: function(line) { DeskStore.helperSaid(member, line) } }
    stderr: SplitParser { onRead: function(line) { console.warn("idasen-kontrol helper: " + line) } }
    // Not onExited, which a helper that could not be started never raises.
    onRunningChanged: if (!running) DeskStore.helperExited(member)
  }

  FileView {
    id: stateFile
    path: member.leading ? member.stateDirectory + "/state.json" : ""
    atomicWrites: true
    printErrors: false
    onLoaded: DeskStore.stateRead(member, text())
    onLoadFailed: DeskStore.stateRead(member, "")
    onSaveFailed: console.warn("idasen-kontrol: could not write " + path)
  }

  // Only ever written.
  FileView {
    id: stateBackup
    path: member.leading ? member.stateDirectory + "/state.json.corrupt" : ""
    preload: false
    atomicWrites: true
    printErrors: false
    onSaveFailed: console.warn("idasen-kontrol: could not write " + path)
  }
}
