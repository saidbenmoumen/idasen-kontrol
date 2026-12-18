import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel
import "AutoMove.js" as AutoMove
// Only for fillText, which holds no state: see DeskStoreMember.
import "DeskStore.js" as DeskStore

// The panel's body: the Desk and its state on top, and under it the view for
// that state. It is given the Desk's state as plain properties and asks for
// things with signals, so it can be drawn without a panel, a store or a Desk.
//
// The hero shows the Height where a panel has its icon, and carries the
// switch that connects and disconnects the Desk, and the control that opens
// the settings. While connected the panel has two pages: the first moves the
// Desk, with the Slots to glide to, and the settings, where the Slots are
// added and edited and Auto move is set up. The settings have a header of
// their own in place of the hero, with the way back.
//
// It also takes the keys, and is the one place where a press of an up or
// down control, key or button, becomes a Nudge or a Hold: see MoveGesture.
// A focus scope, so that it still counts as focused while a field inside it
// has the keyboard.
//
// A Slot is added and edited in a form that takes the place of the settings.
// What the form asks for is answered with formAnswered(). The form is thrown
// away, with what was typed, when the panel closes and when the Desk is no
// longer connected; the settings are left for the first page then too.
FocusScope {
  id: view

  required property QtObject strings
  property bool panelOpen: true
  property bool deskPaired: false
  property bool deskConnected: false
  property bool deskConnecting: false
  // The switch is off: Disconnect was chosen, and holds until Connect.
  property bool stayDisconnected: false
  // Untrusted: the Desk's to choose.
  property string deskName: ""
  // Millimetres. heightMm is 0 until the Height has been read, and the Desk
  // cannot be moved before that.
  property real heightMm: 0
  property bool deskMoving: false
  property string glideState: ""
  property real glideTargetMm: 0
  property int holdRepeatMs: 200
  // [{ name, heightMm }], lowest first. The names are untrusted.
  property var slots: []
  // Auto move's settings, [{ name, enabled, minutes }]; then, while it is on,
  // the Slot it is at and when it goes on, in milliseconds since the epoch.
  property var autoMove: []
  property bool autoOn: false
  property string autoSlot: ""
  property real autoNextAt: 0
  // "" or the reason of the error that last ended the helper, and for
  // "missing-binding" the packages to install.
  property string helperError: ""
  property var missingPackages: []
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property color urgent: Commons.Color.urgent
  property string fontFamily: Style.font.family

  // "home" or "settings": the page under the hero while the Desk is
  // connected.
  property string page: "home"
  // "" or the form that is open, "add" or "edit"; then the name of the Slot
  // being edited, and what the name field starts with.
  property string form: ""
  property string formSlot: ""
  property string formName: ""

  // The clock the time left to Auto move's next Slot is told by. It is only
  // kept going while that is on show.
  property real now: Date.now()

  // Without a binding the helper cannot run, and nothing here can work until
  // the package is installed: the Desk is shown as out of reach whatever
  // Bluetooth says of it.
  readonly property bool blocked: helperError === "missing-binding"
  readonly property bool connected: deskConnected && !blocked
  readonly property bool onSettings: connected && page === "settings"

  // While a form is open the arrow keys still move the Desk; the letters,
  // the digits and Space are the name field's.
  readonly property bool formMode: connected && form !== ""

  readonly property bool canMove: connected && heightMm > 0
  readonly property bool gliding: connected && glideState === "started"
  readonly property string autoProblem: AutoMove.problem(autoMove, slots)
  readonly property var autoNext: autoOn ? AutoMove.nextStep(AutoMove.steps(autoMove, slots), slots, autoSlot) : null
  readonly property string autoText: {
    if (!autoNext || autoNextAt <= 0) return ""
    var minutes = Math.max(1, Math.ceil((autoNextAt - now) / 60000))
    var left = strings.tn("auto.minutes", minutes).arg(Commons.I18n.formatNumber(minutes))
    return DeskStore.fillText(strings.t("panel.autoNext"), [autoNext.name, left])
  }
  readonly property string stateText: {
    if (blocked) return strings.tn("panel.missingBinding", missingPackages.length)
    if (gliding) return strings.t("panel.gliding").arg(Commons.I18n.formatNumber(SlotModel.centimetres(glideTargetMm)))
    // Connected, yet the helper keeps ending before it has read the Height.
    if (connected && helperError !== "" && heightMm <= 0) return strings.t("panel.notResponding")
    if (connected) return strings.t(deskMoving ? "panel.moving" : "panel.connected")
    if (!deskPaired) return strings.t("panel.notPaired")
    return strings.t(deskConnecting ? "panel.connecting" : "panel.disconnected")
  }

  signal closeRequested()
  signal tabRequested(int direction)
  signal pairRequested()
  signal connectRequested()
  signal disconnectRequested()
  signal nudgeRequested(string direction)
  // A Hold's heartbeat: raised when the Hold starts and every holdRepeatMs
  // from then on, until releaseRequested().
  signal holdRequested(string direction)
  signal releaseRequested()
  signal stopRequested()
  signal glideRequested(string slotName)
  // Save the live Height as a new Slot.
  signal addSlotRequested(string name)
  // Rename a Slot, and move it to the live Height when asked to.
  signal editSlotRequested(string slotName, string newName, bool useCurrentHeight)
  signal deleteSlotRequested(string slotName)
  signal autoStartRequested()
  signal autoStopRequested()
  signal autoEnabledRequested(string slotName, bool enabled)
  signal autoMinutesRequested(string slotName, int minutes)

  function openSettings() {
    if (connected) page = "settings"
  }

  function closeSettings() {
    closeForm()
    page = "home"
  }

  // Out of the form, or else out of the settings.
  function goBack() {
    if (formMode) closeForm()
    else closeSettings()
  }

  function openAddForm() {
    formSlot = formName = ""
    form = "add"
  }

  function openEditForm(slotName) {
    if (!SlotModel.findSlot(slots, slotName)) return
    formSlot = formName = slotName
    form = "edit"
  }

  function closeForm() {
    if (form === "") return
    var focused = activeFocus
    form = ""
    // The name field had the keyboard.
    if (focused) forceActiveFocus()
  }

  // The answer to what the form asked for: "" when it was done, which closes
  // the form, or the reason it was not.
  function formAnswered(problem) {
    if (problem === "") closeForm()
    else if (formLoader.item) formLoader.item.refused = true
  }

  function stop() {
    gesture.cancel()
    stopRequested()
  }

  // A press still under way would cancel the Glide with its next heartbeat.
  function glide(slotName) {
    if (!canMove) return
    gesture.cancel()
    glideRequested(slotName)
  }

  // Off when it is on. Until it is set up, the settings it needs instead.
  function toggleAuto() {
    if (autoOn) {
      autoStopRequested()
    } else if (autoProblem !== "") {
      openSettings()
    } else if (canMove) {
      gesture.cancel()
      autoStartRequested()
    }
  }

  function moveKeyDirection(key) {
    if (key === Qt.Key_Up || (!formMode && key === Qt.Key_K)) return "up"
    if (key === Qt.Key_Down || (!formMode && key === Qt.Key_J)) return "down"
    return ""
  }

  // The one thing there is to do while the Desk is not connected.
  function activate() {
    if (blocked) return
    if (!deskPaired) pairRequested()
    else if (!deskConnecting) connectRequested()
  }

  implicitHeight: column.implicitHeight
  focus: true

  // A key let go somewhere else is never heard of here, so a press ends with
  // whatever takes the keyboard or the panel away.
  onActiveFocusChanged: if (!activeFocus) gesture.cancel()
  onPanelOpenChanged: {
    if (panelOpen) {
      now = Date.now()
      return
    }
    gesture.cancel()
    closeSettings()
  }
  onConnectedChanged: if (!connected) closeSettings()
  onFormModeChanged: gesture.cancel()
  onAutoNextAtChanged: now = Date.now()

  Keys.priority: Keys.BeforeItem
  Keys.onPressed: function(event) {
    var direction = moveKeyDirection(event.key)
    if (direction !== "") {
      // A key kept down repeats, as releases and presses marked as repeats.
      // Only the press that began it counts.
      if (!event.isAutoRepeat) gesture.press(direction, event.key)
      event.accepted = true
    } else if (event.key === Qt.Key_Escape) {
      if (formMode || onSettings) goBack()
      else closeRequested()
      event.accepted = true
    } else if (event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
      // Not out of a form: going to the next panel would throw it away.
      if (!formMode) tabRequested((event.modifiers & Qt.ShiftModifier) || event.key === Qt.Key_Backtab ? -1 : 1)
      event.accepted = true
    } else if (formMode) {
      return
    } else if (connected && event.key === Qt.Key_Space) {
      if (!event.isAutoRepeat) stop()
      event.accepted = true
    } else if (connected && event.key >= Qt.Key_1 && event.key <= Qt.Key_9) {
      if (!event.isAutoRepeat && event.key - Qt.Key_1 < slots.length) glide(slots[event.key - Qt.Key_1].name)
      event.accepted = true
    } else if (!connected && (event.key === Qt.Key_Return || event.key === Qt.Key_Enter || event.key === Qt.Key_Space)) {
      if (!event.isAutoRepeat) activate()
      event.accepted = true
    }
  }
  Keys.onReleased: function(event) {
    if (moveKeyDirection(event.key) === "") return
    if (!event.isAutoRepeat) gesture.lift(event.key)
    event.accepted = true
  }

  MoveGesture {
    id: gesture
    canMove: view.canMove
    holdRepeatMs: view.holdRepeatMs
    onNudge: function(direction) { view.nudgeRequested(direction) }
    onHold: function(direction) { view.holdRequested(direction) }
    onRelease: view.releaseRequested()
  }

  // Ticks the time left to Auto move's next Slot.
  Timer {
    interval: 1000
    repeat: true
    running: view.panelOpen && view.autoOn
    onTriggered: view.now = Date.now()
  }

  Component {
    id: deskIcon

    Text {
      textFormat: Text.PlainText
      text: "󱈹"
      color: view.foreground
      font.family: view.fontFamily
      font.pixelSize: Style.font.display
    }
  }

  Component {
    id: heightIcon

    HeightReadout {
      strings: view.strings
      heightMm: view.heightMm
      foreground: view.foreground
      fontFamily: view.fontFamily
    }
  }

  Component {
    id: heroControls

    Row {
      spacing: Style.space(4)

      ToggleSwitch {
        id: connectSwitch
        anchors.verticalCenter: parent.verticalCenter
        checked: !view.stayDisconnected
        foreground: view.foreground
        accent: view.accent
        onToggled: {
          if (checked) view.disconnectRequested()
          else view.connectRequested()
        }

        PanelToolTip {
          visible: connectSwitch.containsMouse
          text: view.strings.t(connectSwitch.checked ? "panel.disconnectHint" : "panel.connectHint")
          fontFamily: view.fontFamily
        }
      }

      PanelActionButton {
        anchors.verticalCenter: parent.verticalCenter
        visible: view.connected
        iconText: "󰒓"
        tooltipText: view.strings.t("panel.settingsHint")
        foreground: view.foreground
        fontFamily: view.fontFamily
        onClicked: view.openSettings()
      }
    }
  }

  Column {
    id: column
    width: parent.width
    spacing: Style.space(14)

    PanelHero {
      width: parent.width
      visible: !view.onSettings
      title: view.deskName !== "" ? view.deskName : view.strings.t("desk.name")
      meta: view.stateText
      foreground: view.foreground
      fontFamily: view.fontFamily
      iconOpacity: view.connected ? 1.0 : 0.5
      iconComponent: view.connected ? heightIcon : deskIcon
      // Nothing to switch before the Desk is Paired, nor without the helper.
      trailingControl: view.blocked || !view.deskPaired ? null : heroControls
    }

    SettingsHeader {
      width: parent.width
      visible: view.onSettings
      strings: view.strings
      backHint: view.strings.t(view.formMode ? "form.cancelHint" : "settings.backHint")
      foreground: view.foreground
      fontFamily: view.fontFamily
      onBackRequested: view.goBack()
    }

    MissingBindingView {
      width: parent.width
      visible: view.blocked
      strings: view.strings
      packages: view.missingPackages
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
    }

    NotPairedView {
      width: parent.width
      visible: !view.blocked && !view.deskConnected && !view.deskPaired
      strings: view.strings
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onPairRequested: view.pairRequested()
    }

    DisconnectedView {
      width: parent.width
      visible: !view.blocked && !view.deskConnected && view.deskPaired
      strings: view.strings
      stayDisconnected: view.stayDisconnected
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
    }

    // On the first page, and over a form, so the Desk can be moved to the
    // Height a Slot is to have.
    ConnectedView {
      width: parent.width
      visible: view.connected && (!view.onSettings || view.formMode)
      strings: view.strings
      heightMm: view.heightMm
      deskMoving: view.deskMoving || view.gliding
      heldDirection: gesture.direction
      formMode: view.formMode
      autoOn: view.autoOn
      autoProblem: view.autoProblem
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onMovePressed: function(direction) { gesture.press(direction, "pointer") }
      onMoveReleased: gesture.lift("pointer")
      onMoveCanceled: gesture.cancel()
      onStopRequested: view.stop()
      onAutoRequested: view.toggleAuto()
    }

    PanelSeparator {
      visible: view.connected && (!view.onSettings || view.formMode)
      foreground: view.foreground
    }

    SlotGrid {
      width: parent.width
      visible: view.connected && !view.onSettings && !view.formMode
      strings: view.strings
      slots: view.slots
      autoText: view.autoText
      heightMm: view.heightMm
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onGlideRequested: function(slotName) { view.glide(slotName) }
    }

    SettingsView {
      width: parent.width
      visible: view.onSettings && !view.formMode
      strings: view.strings
      slots: view.slots
      heightMm: view.heightMm
      autoMove: view.autoMove
      foreground: view.foreground
      accent: view.accent
      urgent: view.urgent
      fontFamily: view.fontFamily
      onAddSlotRequested: view.openAddForm()
      onEditSlotRequested: function(slotName) { view.openEditForm(slotName) }
      onAutoEnabledRequested: function(slotName, enabled) { view.autoEnabledRequested(slotName, enabled) }
      onAutoMinutesRequested: function(slotName, minutes) { view.autoMinutesRequested(slotName, minutes) }
    }

    // Built anew each time, so nothing of one form is left for the next.
    Loader {
      id: formLoader
      width: parent.width
      active: view.formMode
      visible: active
      onLoaded: {
        item.name = view.formName
        item.takeKeyboard()
      }

      sourceComponent: SlotForm {
        strings: view.strings
        slots: view.slots
        slotName: view.formSlot
        heightMm: view.heightMm
        deskMoving: view.deskMoving || view.gliding
        foreground: view.foreground
        accent: view.accent
        urgent: view.urgent
        fontFamily: view.fontFamily
        onSaveRequested: function(name, useCurrentHeight) {
          if (view.form === "add") view.addSlotRequested(name)
          else view.editSlotRequested(view.formSlot, name, useCurrentHeight)
        }
        onDeleteRequested: view.deleteSlotRequested(view.formSlot)
        onCanceled: view.closeForm()
      }
    }
  }
}
