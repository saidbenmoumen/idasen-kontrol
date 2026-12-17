import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The panel's body: the Desk and its state on top, and under it the view for
// that state. It is given the Desk's state as plain properties and asks for
// things with signals, so it can be drawn without a panel, a store or a Desk.
//
// It also takes the keys, and is the one place where a press of an up or
// down control, key or button, becomes a Nudge or a Hold: see MoveGesture.
// A focus scope, so that it still counts as focused while a field inside it
// has the keyboard.
FocusScope {
  id: view

  required property QtObject strings
  property bool panelOpen: true
  property bool deskPaired: false
  property bool deskConnected: false
  property bool deskConnecting: false
  // Untrusted: the Desk's to choose.
  property string deskName: ""
  // Millimetres. heightMm is 0 until the Height has been read, and the Desk
  // cannot be moved before that.
  property real heightMm: 0
  property bool deskMoving: false
  property string glideState: ""
  property real glideTargetMm: 0
  property int holdRepeatMs: 200
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  // Set while a form with a name field is open. The arrow keys still move
  // the Desk; the letters and Space are the field's.
  property bool formMode: false

  readonly property bool canMove: deskConnected && heightMm > 0
  readonly property bool gliding: deskConnected && glideState === "started"
  readonly property string stateText: {
    if (gliding) return strings.t("panel.gliding").arg(Commons.I18n.formatNumber(Math.round(glideTargetMm / 10)))
    if (deskConnected) return strings.t(deskMoving ? "panel.moving" : "panel.connected")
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

  function stop() {
    gesture.cancel()
    stopRequested()
  }

  function moveKeyDirection(key) {
    if (key === Qt.Key_Up || (!formMode && key === Qt.Key_K)) return "up"
    if (key === Qt.Key_Down || (!formMode && key === Qt.Key_J)) return "down"
    return ""
  }

  // The one thing there is to do while the Desk is not connected.
  function activate() {
    if (!deskPaired) pairRequested()
    else if (!deskConnecting) connectRequested()
  }

  implicitHeight: column.implicitHeight
  focus: true

  // A key let go somewhere else is never heard of here, so a press ends with
  // whatever takes the keyboard or the panel away.
  onActiveFocusChanged: if (!activeFocus) gesture.cancel()
  onPanelOpenChanged: if (!panelOpen) gesture.cancel()
  onFormModeChanged: gesture.cancel()

  Keys.priority: Keys.BeforeItem
  Keys.onPressed: function(event) {
    var direction = moveKeyDirection(event.key)
    if (direction !== "") {
      // A key kept down repeats, as releases and presses marked as repeats.
      // Only the press that began it counts.
      if (!event.isAutoRepeat) gesture.press(direction, event.key)
      event.accepted = true
    } else if (event.key === Qt.Key_Escape) {
      closeRequested()
      event.accepted = true
    } else if (event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
      tabRequested((event.modifiers & Qt.ShiftModifier) || event.key === Qt.Key_Backtab ? -1 : 1)
      event.accepted = true
    } else if (formMode) {
      return
    } else if (deskConnected && event.key === Qt.Key_Space) {
      if (!event.isAutoRepeat) stop()
      event.accepted = true
    } else if (!deskConnected && (event.key === Qt.Key_Return || event.key === Qt.Key_Enter || event.key === Qt.Key_Space)) {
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

  Component {
    id: disconnectButton

    Button {
      text: view.strings.t("panel.disconnect")
      bordered: true
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onClicked: view.disconnectRequested()
    }
  }

  Column {
    id: column
    width: parent.width
    spacing: Style.space(14)

    PanelHero {
      width: parent.width
      title: view.deskName !== "" ? view.deskName : view.strings.t("desk.name")
      meta: view.stateText
      foreground: view.foreground
      fontFamily: view.fontFamily
      iconOpacity: view.deskConnected ? 1.0 : 0.5
      iconComponent: Component {
        Text {
          textFormat: Text.PlainText
          text: "󱈹"
          color: view.foreground
          font.family: view.fontFamily
          font.pixelSize: Style.font.display
        }
      }
      trailingControl: view.deskConnected ? disconnectButton : null
    }

    PanelSeparator { foreground: view.foreground }

    NotPairedView {
      width: parent.width
      visible: !view.deskConnected && !view.deskPaired
      strings: view.strings
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onPairRequested: view.pairRequested()
    }

    DisconnectedView {
      width: parent.width
      visible: !view.deskConnected && view.deskPaired
      strings: view.strings
      deskConnecting: view.deskConnecting
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onConnectRequested: view.connectRequested()
    }

    ConnectedView {
      width: parent.width
      visible: view.deskConnected
      strings: view.strings
      heightMm: view.heightMm
      deskMoving: view.deskMoving || view.gliding
      heldDirection: gesture.direction
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onMovePressed: function(direction) { gesture.press(direction, "pointer") }
      onMoveReleased: gesture.lift("pointer")
      onMoveCanceled: gesture.cancel()
      onStopRequested: view.stop()
    }
  }
}
