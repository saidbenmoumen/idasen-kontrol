import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel

// One Slot. Pressing the row asks for a Glide to it, and the control at its
// end for its edit form.
CursorSurface {
  id: row

  required property QtObject strings
  // Untrusted: typed by the user, or read from the state file.
  property string name: ""
  // Millimetres.
  property real heightMm: 0
  // "" or the digit key that stands for this row.
  property string keyText: ""
  // Off while the Desk cannot be sent anywhere. The Slot can still be edited.
  property bool pressable: true
  property string fontFamily: Style.font.family

  // One highlight at a time: the row's, or its edit control's.
  property bool editHovered: false

  signal glideRequested()
  signal editRequested()

  hasCursor: hover.hovered && !editHovered && pressable
  implicitHeight: Style.space(30)

  HoverHandler { id: hover }

  MouseArea {
    anchors.fill: parent
    enabled: row.pressable
    cursorShape: Qt.PointingHandCursor
    onClicked: row.glideRequested()
  }

  Text {
    id: key
    textFormat: Text.PlainText
    anchors.left: parent.left
    anchors.leftMargin: Style.space(10)
    anchors.verticalCenter: parent.verticalCenter
    // As wide as a digit whether or not the row has one, so the names line up.
    width: Math.ceil(digit.width)
    horizontalAlignment: Text.AlignHCenter
    text: row.keyText
    color: Qt.darker(row.foreground, 1.5)
    opacity: row.pressable ? 1 : 0.45
    font.family: row.fontFamily
    font.pixelSize: Style.font.bodySmall

    TextMetrics {
      id: digit
      font: key.font
      text: "8"
    }
  }

  Text {
    textFormat: Text.PlainText
    anchors.left: key.right
    anchors.leftMargin: Style.space(10)
    anchors.right: centimetres.left
    anchors.rightMargin: Style.space(10)
    anchors.verticalCenter: parent.verticalCenter
    horizontalAlignment: Text.AlignLeft
    text: row.name
    color: row.foreground
    opacity: row.pressable ? 1 : 0.45
    font.family: row.fontFamily
    font.pixelSize: Style.font.body
    font.bold: row.current
    elide: Text.ElideRight
    maximumLineCount: 1
  }

  Text {
    id: centimetres
    textFormat: Text.PlainText
    anchors.right: edit.left
    anchors.rightMargin: Style.space(8)
    anchors.verticalCenter: parent.verticalCenter
    text: row.strings.t("slots.height").arg(Commons.I18n.formatNumber(SlotModel.centimetres(row.heightMm)))
    color: row.current ? row.foreground : Qt.darker(row.foreground, 1.4)
    opacity: row.pressable ? 1 : 0.45
    font.family: row.fontFamily
    font.pixelSize: Style.font.body
  }

  PanelActionButton {
    id: edit
    anchors.right: parent.right
    anchors.rightMargin: Style.space(6)
    anchors.verticalCenter: parent.verticalCenter
    iconText: "󰏫"
    tooltipText: row.strings.t("slots.editHint")
    foreground: row.foreground
    // Quiet until the pointer is on its row.
    opacity: hover.hovered ? 1 : 0.5
    fontFamily: row.fontFamily
    onHovered: function(isHovered) { row.editHovered = isHovered }
    onClicked: row.editRequested()
  }
}
