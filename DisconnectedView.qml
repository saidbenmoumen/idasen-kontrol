import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Shown while the Desk is Paired but not connected. The hero's switch
// connects and disconnects it, so this only says what the switch is doing.
Column {
  id: view

  required property QtObject strings
  // The switch is off: the Desk is left alone until it is turned on.
  property bool stayDisconnected: false
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  Text {
    textFormat: Text.PlainText
    width: parent.width
    horizontalAlignment: Text.AlignLeft
    text: view.strings.t(view.stayDisconnected ? "panel.switchedOff" : "panel.searching")
    color: Qt.darker(view.foreground, 1.4)
    font.family: view.fontFamily
    font.pixelSize: Style.font.body
    wrapMode: Text.WordWrap
  }
}
