import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel

// One Slot in the settings. Pressing the row, or the control at its end, asks
// for its edit form.
CursorSurface {
  id: row

  required property QtObject strings
  // Untrusted: typed by the user, or read from the state file.
  property string name: ""
  property real heightMm: 0
  property string fontFamily: Style.font.family

  // One highlight at a time: the row's, or its edit control's.
  property bool editHovered: false

  signal editRequested()

  hasCursor: hover.hovered && !editHovered
  implicitHeight: Style.space(30)

  HoverHandler { id: hover }

  MouseArea {
    anchors.fill: parent
    cursorShape: Qt.PointingHandCursor
    onClicked: row.editRequested()
  }

  Text {
    textFormat: Text.PlainText
    anchors.left: parent.left
    anchors.leftMargin: Style.space(10)
    anchors.right: centimetres.left
    anchors.rightMargin: Style.space(10)
    anchors.verticalCenter: parent.verticalCenter
    horizontalAlignment: Text.AlignLeft
    text: row.name
    color: row.foreground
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
