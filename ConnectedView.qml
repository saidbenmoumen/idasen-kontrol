import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Shown while the Desk is connected: its Height, and what moves it.
Column {
  id: view

  required property QtObject strings
  // Millimetres; 0 until the Height has been read, and the Desk cannot be
  // moved before that.
  property real heightMm: 0
  property bool deskMoving: false
  // "" or the direction of the press under way, see MoveControls.
  property string heldDirection: ""
  // Set while a form has the keyboard: only the arrow keys move the Desk
  // then, and no key stops it.
  property bool formMode: false
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  readonly property bool canMove: heightMm > 0

  signal movePressed(string direction)
  signal moveReleased()
  signal moveCanceled()
  signal stopRequested()

  spacing: Style.space(14)

  Item {
    width: parent.width
    implicitHeight: Math.max(readout.implicitHeight, controls.implicitHeight)

    HeightReadout {
      id: readout
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      strings: view.strings
      heightMm: view.heightMm
      foreground: view.foreground
      fontFamily: view.fontFamily
    }

    MoveControls {
      id: controls
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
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

  Button {
    width: parent.width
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
}
