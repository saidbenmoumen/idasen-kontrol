import QtQuick
import qs.Commons
import qs.Commons as Commons

// The up and down controls, side by side. They only tell what is done to
// them; what a press means, a Nudge or a Hold, is MoveGesture's to say.
Row {
  id: controls

  // "" or the direction being moved in, to show its control pressed when a
  // key is doing the pressing.
  property string heldDirection: ""
  property string upHint: ""
  property string downHint: ""
  property real buttonWidth: Style.space(44)
  property real buttonHeight: Style.space(32)
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  signal pressed(string direction)
  signal released(string direction)
  signal canceled()

  spacing: Style.spacing.controlGap

  HoldButton {
    width: controls.buttonWidth
    height: controls.buttonHeight
    iconText: "󰅃"
    tooltipText: controls.upHint
    held: controls.heldDirection === "up"
    foreground: controls.foreground
    accent: controls.accent
    fontFamily: controls.fontFamily
    onPressed: controls.pressed("up")
    onReleased: controls.released("up")
    onCanceled: controls.canceled()
  }

  HoldButton {
    width: controls.buttonWidth
    height: controls.buttonHeight
    iconText: "󰅀"
    tooltipText: controls.downHint
    held: controls.heldDirection === "down"
    foreground: controls.foreground
    accent: controls.accent
    fontFamily: controls.fontFamily
    onPressed: controls.pressed("down")
    onReleased: controls.released("down")
    onCanceled: controls.canceled()
  }
}
