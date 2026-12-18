import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
// Only for what holds no state, its text functions and constants: this file's
// copy of the store is not the one the Desk is in. See DeskStoreMember.
import "DeskStore.js" as DeskStore
import "SlotModel.js" as SlotModel

Panel {
  id: root
  moduleName: "saidbenmoumen.idasen-kontrol"
  ipcTarget: "saidbenmoumen.idasen-kontrol"
  // The shell commands below answer the target, not the base's handler.
  manageIpc: false

  // `omarchy agent look plugin` runs the widget under this name and without
  // a bar. There the Desk, the helper and the state file are left alone, no
  // shell command is answered, and the properties below are set from outside.
  readonly property bool previewMode: moduleName === "preview"

  // The Desk store's state: see DeskStoreMember.
  property alias deskPaired: store.deskPaired
  property alias deskConnected: store.deskConnected
  property alias deskConnecting: store.deskConnecting
  property alias stayDisconnected: store.stayDisconnected
  property alias deskName: store.deskName
  property alias heightMm: store.heightMm
  property alias deskMoving: store.deskMoving
  property alias glideState: store.glideState
  property alias glideTargetMm: store.glideTargetMm
  property alias slots: store.slots
  property alias autoMove: store.autoMove
  property alias autoOn: store.autoOn
  property alias autoSlot: store.autoSlot
  property alias autoNextAt: store.autoNextAt
  property alias helperError: store.helperError
  property alias missingPackages: store.missingPackages

  // Without a binding the helper cannot run: see DeskView.
  readonly property bool blocked: helperError === "missing-binding"

  readonly property string tooltipText: {
    if (blocked) return strings.tn("bar.missingBinding", missingPackages.length)
    if (!deskConnected) {
      if (!deskPaired) return strings.t("bar.notPaired")
      return strings.t(deskConnecting ? "bar.connecting" : "bar.disconnected")
    }
    var name = deskName !== "" ? deskName : strings.t("desk.name")
    if (heightMm <= 0) return name
    var centimetres = Commons.I18n.formatNumber(SlotModel.centimetres(heightMm))
    return DeskStore.fillText(strings.t("bar.connected"), [centimetres, name])
  }

  readonly property string icon: "󱈹"
  readonly property QtObject strings: Translations { directory: Qt.resolvedUrl("i18n") }

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  // Pairing is the Bluetooth panel's job. A plugin may only summon its own
  // panel through the bar, so this one is asked for the way a key binding
  // would.
  function openBluetooth() {
    if (!previewMode) Util.execArgv(["omarchy-shell", "shell", "summon", "omarchy.bluetooth"])
  }

  // A shell command reaches one copy of the widget, the first of the one per
  // monitor. The shell knows which copy is open and which monitor is focused,
  // so the panel is opened and closed through it, as a panel key binding does.
  // False when the shell did not do it, which leaves it to the copy asked.
  function askShell(method) {
    var shell = bar ? bar.shell : null
    return !!shell && typeof shell[method] === "function" && shell[method](ipcTarget, "{}") === true
  }

  // Passes on what the store answered: "" when it acted, the reason when it
  // could not. A key binding has nowhere to show a reason, so it is notified.
  function notifyRefusal(reason, slotName) {
    if (reason === "") return ""
    // The name is whatever the binding passed: it is cut to a length, and
    // goes in the headline, which notifications show as plain text.
    var headline = reason === "unknown-slot"
      ? DeskStore.fillText(strings.t("notify.unknownSlot"), [DeskStore.cleanText(slotName)])
      : strings.t("notify.notConnected")
    Util.execArgv(["omarchy-notification-send", "-g", icon, headline])
    return reason
  }

  DeskStoreMember {
    id: store
    live: !root.previewMode
  }

  ShellIpc {
    target: root.previewMode ? "" : root.ipcTarget

    function open(): void { if (!root.askShell("summon")) root.open() }
    function close(): void { if (!root.askShell("hide")) root.close() }
    function toggle(): void { if (!root.askShell("toggle")) root.toggle() }
    function slot(name: string): string { return root.notifyRefusal(store.glideToSlot(name), name) }
    function stop(): string { return root.notifyRefusal(store.stop(), "") }
  }

  BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: root.icon
    dimmed: !root.deskConnected || root.blocked
    tooltipText: root.tooltipText
    onPressed: root.toggle()
  }

  KeyboardPanel {
    id: panel
    anchorItem: button
    owner: root
    bar: root.bar
    open: root.opened
    focusTarget: panel.loadedContent
    contentWidth: panel.fittedContentWidth(Style.space(320))
    contentHeight: panel.fittedContentHeight(panel.loadedContentHeight)

    content: DeskView {
      id: deskView
      anchors.fill: parent
      strings: root.strings
      panelOpen: root.opened
      deskPaired: root.deskPaired
      deskConnected: root.deskConnected
      deskConnecting: root.deskConnecting
      stayDisconnected: root.stayDisconnected
      deskName: root.deskName
      heightMm: root.heightMm
      deskMoving: root.deskMoving
      glideState: root.glideState
      glideTargetMm: root.glideTargetMm
      holdRepeatMs: DeskStore.HOLD_REPEAT_MS
      slots: root.slots
      autoMove: root.autoMove
      autoOn: root.autoOn
      autoSlot: root.autoSlot
      autoNextAt: root.autoNextAt
      helperError: root.helperError
      missingPackages: root.missingPackages
      foreground: root.bar ? root.bar.foreground : Commons.Color.foreground
      urgent: root.bar ? root.bar.urgent : Commons.Color.urgent
      fontFamily: root.bar ? root.bar.fontFamily : Style.font.family
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }
      onPairRequested: root.openBluetooth()
      onConnectRequested: store.connect()
      onDisconnectRequested: store.disconnect()
      onNudgeRequested: function(direction) { store.nudge(direction) }
      onHoldRequested: function(direction) { store.hold(direction) }
      onReleaseRequested: store.release()
      onStopRequested: store.stop()
      onGlideRequested: function(slotName) { store.glideToSlot(slotName) }
      onAddSlotRequested: function(name) { deskView.formAnswered(store.addSlot(name)) }
      onEditSlotRequested: function(slotName, newName, useCurrentHeight) {
        deskView.formAnswered(store.editSlot(slotName, newName, useCurrentHeight))
      }
      onDeleteSlotRequested: function(slotName) { deskView.formAnswered(store.deleteSlot(slotName)) }
      onAutoStartRequested: store.startAuto()
      onAutoStopRequested: store.stopAuto()
      onAutoEnabledRequested: function(slotName, enabled) { store.setAutoEnabled(slotName, enabled) }
      onAutoMinutesRequested: function(slotName, minutes) { store.setAutoMinutes(slotName, minutes) }
    }
  }
}
