import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Shown while the Desk is connected: what moves it, in one row. Stop and
// Auto share what the up and down controls leave.
Item {
  id: view

  required property QtObject strings
  // Millimetres; 0 until the Height has been read, and the Desk cannot be
  // moved before that.
  property real heightMm: 0
  property bool deskMoving: false
  // "" or the direction of the press under way, see MoveControls.
  property string heldDirection: ""
  // Set while a form has the keyboard: only the arrow keys move the Desk
  // then, and no key stops it. Auto move's control is left out.
  property bool formMode: false
  property bool autoOn: false
  // "" when Auto move is set up, otherwise why not: see AutoMove.problem().
  property string autoProblem: ""
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  readonly property bool canMove: heightMm > 0
  readonly property bool showAuto: !formMode
  readonly property real gap: Style.spacing.controlGap
  readonly property real wideRoom: width - controls.width - gap * (showAuto ? 2 : 1)

  signal movePressed(string direction)
  signal moveReleased()
  signal moveCanceled()
  signal stopRequested()
  // Auto move's control was pressed: to turn it on or off, or to set it up.
  signal autoRequested()

  implicitHeight: stop.implicitHeight

  Row {
    anchors.fill: parent
    spacing: view.gap

    Button {
      id: stop
      width: view.showAuto ? Math.floor(view.wideRoom / 2) : view.wideRoom
      height: parent.height
      iconText: "󰓛"
      text: view.strings.t("panel.stop")
      tooltipText: view.strings.t(view.formMode ? "form.stopHint" : "panel.stopHint")
      bordered: true
      // There is nothing to stop while the Desk is at rest.
      enabled: view.canMove && view.deskMoving
      opacity: enabled ? 1 : 0.45
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onClicked: view.stopRequested()
    }

    Button {
      // The rounding of Stop's share is left to this one.
      width: view.wideRoom - stop.width
      height: parent.height
      visible: view.showAuto
      iconText: "󰁪"
      text: view.strings.t("panel.auto")
      tooltipText: view.strings.t(view.autoOn ? "panel.autoStopHint"
        : view.autoProblem !== "" ? "panel.autoSetUpHint" : "panel.autoStartHint")
      bordered: true
      selected: view.autoOn
      // It can always be turned off, and set up, but only started from a
      // known Height.
      enabled: view.autoOn || view.autoProblem !== "" || view.canMove
      opacity: enabled ? 1 : 0.45
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onClicked: view.autoRequested()
    }

    MoveControls {
      id: controls
      buttonHeight: parent.height
      enabled: view.canMove
      heldDirection: view.heldDirection
      upHint: view.strings.t(view.formMode ? "form.upHint" : "panel.upHint")
      downHint: view.strings.t(view.formMode ? "form.downHint" : "panel.downHint")
      foreground: view.foreground
      accent: view.accent
      fontFamily: view.fontFamily
      onPressed: function(direction) { view.movePressed(direction) }
      onReleased: view.moveReleased()
      onCanceled: view.moveCanceled()
    }
  }
}
