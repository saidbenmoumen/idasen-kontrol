import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Shown while no Desk is Paired. Pairing is Omarchy's Bluetooth panel's job.
Column {
  id: view

  required property QtObject strings
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  signal pairRequested()

  spacing: Style.space(12)

  Text {
    textFormat: Text.PlainText
    width: parent.width
    text: view.strings.t("panel.pairHint")
    color: Qt.darker(view.foreground, 1.4)
    font.family: view.fontFamily
    font.pixelSize: Style.font.body
    wrapMode: Text.WordWrap
  }

  Button {
    width: parent.width
    iconText: "󰂯"
    text: view.strings.t("panel.openBluetooth")
    bordered: true
    foreground: view.foreground
    accent: view.accent
    fontFamily: view.fontFamily
    onClicked: view.pairRequested()
  }
}
