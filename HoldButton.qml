import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// A button that tells when it is pressed and when it is let go, which the
// kit's Button, made for clicks, does not. Drawn like one.
//
// A press lasts only while the pointer is down on the button: sliding off it
// ends the press as canceled(), the same as a press that is taken away, and
// letting go after that tells nothing more.
BorderSurface {
  id: control

  property string iconText: ""
  property string tooltipText: ""
  // Pressed from elsewhere: by its key.
  property bool held: false
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  signal pressed()
  signal released()
  signal canceled()

  readonly property bool down: mouse.engaged || held
  readonly property bool hot: down || mouse.containsMouse

  implicitWidth: Style.space(56)
  implicitHeight: Style.space(32)
  radius: Style.cornerRadius
  opacity: enabled ? 1 : 0.45
  color: down ? Style.pressedFillFor(foreground, accent)
    : hot ? Style.hoverFillFor(foreground, accent)
    : "transparent"
  borderSpec: Border.controlSpec(hot ? "hover-cursor" : "normal", foreground, accent)

  Behavior on color { ColorAnimation { duration: Style.duration(120) } }

  scale: down ? 0.97 : 1
  Behavior on scale {
    NumberAnimation {
      duration: Style.duration(160)
      easing.type: Easing.Bezier
      easing.bezierCurve: Style.easeOut
    }
  }

  Text {
    textFormat: Text.PlainText
    anchors.centerIn: parent
    text: control.iconText
    color: control.foreground
    font.family: control.fontFamily
    font.pixelSize: Style.font.iconLarge
  }

  MouseArea {
    id: mouse

    property bool engaged: false
    function disengage() {
      if (!engaged) return
      engaged = false
      control.canceled()
    }

    anchors.fill: parent
    // Undoes the press scale, so the button only looks smaller: a press near
    // its edge has not slid off it.
    scale: 1 / control.scale
    hoverEnabled: true
    cursorShape: control.enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
    onPressed: {
      engaged = true
      control.pressed()
    }
    onReleased: {
      if (!engaged) return
      engaged = false
      control.released()
    }
    onCanceled: disengage()
    onContainsPressChanged: if (!containsPress) disengage()
  }

  PanelToolTip {
    visible: control.tooltipText !== "" && mouse.containsMouse && !mouse.pressed
    text: control.tooltipText
    fontFamily: control.fontFamily
  }
}
