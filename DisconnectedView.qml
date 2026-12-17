import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Shown while the Desk is Paired but not connected.
Column {
  id: view

  required property QtObject strings
  property bool deskConnecting: false
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  signal connectRequested()

  Button {
    width: parent.width
    text: view.strings.t("panel.connect")
    bordered: true
    enabled: !view.deskConnecting
    opacity: enabled ? 1 : 0.45
    foreground: view.foreground
    accent: view.accent
    fontFamily: view.fontFamily
    onClicked: view.connectRequested()
  }
}
