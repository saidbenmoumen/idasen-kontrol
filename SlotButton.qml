import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel

// One Slot on the panel's first page: pressing it asks for a Glide there.
// Drawn like the kit's bordered Button, with the Slot's Height after its name.
BorderSurface {
  id: control

  required property QtObject strings
  // Untrusted: typed by the user, or read from the state file.
  property string name: ""
  property real heightMm: 0
  // The Desk is at this Slot.
  property bool current: false
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  signal clicked()

  readonly property bool hot: mouse.containsMouse && enabled
  readonly property color textColor: current ? Style.selectedStateColor(foreground, accent) : foreground

  implicitHeight: Math.max(Style.spacing.controlHeight, label.implicitHeight + Style.spacing.controlPaddingY * 2)
  radius: Style.cornerRadius
  opacity: enabled ? 1 : 0.45
  color: mouse.pressed ? Style.pressedFillFor(foreground, accent)
    : hot ? Style.hoverFillFor(foreground, accent)
    : current ? Style.selectedFillFor(foreground, accent)
    : "transparent"
  borderSpec: Border.controlSpec(hot ? "hover-cursor"
    : current && Border.controlHasWidth("selected") ? "selected"
    : "normal", foreground, accent)

  Behavior on color { ColorAnimation { duration: Style.duration(120) } }

  scale: mouse.pressed ? 0.97 : 1
  Behavior on scale {
    NumberAnimation {
      duration: Style.duration(160)
      easing.type: Easing.Bezier
      easing.bezierCurve: Style.easeOut
    }
  }

  Text {
    id: label
    textFormat: Text.PlainText
    anchors.left: parent.left
    anchors.leftMargin: Style.spacing.controlPaddingX
    anchors.right: centimetres.left
    anchors.rightMargin: Style.space(6)
    anchors.verticalCenter: parent.verticalCenter
    horizontalAlignment: Text.AlignLeft
    text: control.name
    color: control.textColor
    font.family: control.fontFamily
    font.pixelSize: Style.font.body
    font.bold: control.current
    elide: Text.ElideRight
    maximumLineCount: 1
  }

  Text {
    id: centimetres
    textFormat: Text.PlainText
    anchors.right: parent.right
    anchors.rightMargin: Style.spacing.controlPaddingX
    anchors.verticalCenter: parent.verticalCenter
    text: control.strings.t("slots.height").arg(Commons.I18n.formatNumber(SlotModel.centimetres(control.heightMm)))
    color: control.current ? control.textColor : Qt.darker(control.foreground, 1.4)
    font.family: control.fontFamily
    font.pixelSize: Style.font.bodySmall
  }

  MouseArea {
    id: mouse
    anchors.fill: parent
    // Undoes the press scale, so the button only looks smaller: a press near
    // its edge still counts when it is let go there.
    scale: 1 / control.scale
    hoverEnabled: true
    cursorShape: control.enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
    onClicked: control.clicked()
  }
}
