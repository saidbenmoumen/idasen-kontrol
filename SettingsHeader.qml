import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The settings page's header, in place of the Desk's: the way back, and the
// page's title.
Item {
  id: header

  required property QtObject strings
  property string backHint: ""
  property color foreground: Commons.Color.foreground
  property string fontFamily: Style.font.family

  signal backRequested()

  implicitHeight: Math.max(back.implicitHeight, title.implicitHeight)

  PanelActionButton {
    id: back
    anchors.left: parent.left
    anchors.verticalCenter: parent.verticalCenter
    // Points the way back, which a right-to-left layout turns around.
    iconText: header.LayoutMirroring.enabled ? "󰁔" : "󰁍"
    tooltipText: header.backHint
    fontSize: Style.font.iconLarge
    foreground: header.foreground
    fontFamily: header.fontFamily
    onClicked: header.backRequested()
  }

  Text {
    id: title
    textFormat: Text.PlainText
    anchors.left: back.right
    anchors.leftMargin: Style.space(8)
    anchors.right: parent.right
    anchors.verticalCenter: parent.verticalCenter
    horizontalAlignment: Text.AlignLeft
    text: header.strings.t("settings.title")
    color: header.foreground
    font.family: header.fontFamily
    font.pixelSize: Style.font.title
    font.bold: true
    elide: Text.ElideRight
  }
}
