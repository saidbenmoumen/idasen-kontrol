import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Shown in place of every other view while the helper cannot run for want of
// a Python binding: what to install, and that the shell has to be restarted,
// as the helper is not tried again before that.
Column {
  id: view

  required property QtObject strings
  // The packages the bindings come from, as the helper named them.
  property var packages: []
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  spacing: Style.space(10)

  component Note: Text {
    textFormat: Text.PlainText
    width: view.width
    horizontalAlignment: Text.AlignLeft
    color: Qt.darker(view.foreground, 1.4)
    font.family: view.fontFamily
    font.pixelSize: Style.font.body
    wrapMode: Text.WordWrap
  }

  // A command to type in a terminal. It reads left to right in every language.
  component Command: BorderSurface {
    property alias text: line.text

    width: view.width
    implicitHeight: line.implicitHeight + 2 * Style.spacing.controlPaddingY
    radius: Style.cornerRadius
    color: Style.normalFillFor(view.foreground, view.accent)
    borderSpec: Border.controlSpec("normal", view.foreground, view.accent)

    Text {
      id: line
      textFormat: Text.PlainText
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.margins: Style.spacing.controlPaddingX
      anchors.verticalCenter: parent.verticalCenter
      horizontalAlignment: Text.AlignLeft
      color: view.foreground
      font.family: view.fontFamily
      font.pixelSize: Style.font.body
      wrapMode: Text.Wrap
      LayoutMirroring.enabled: false
    }
  }

  Note { text: view.strings.tn("missing.install", view.packages.length) }

  // One command to a package: a line too long for the panel would be broken
  // at a hyphen, inside a name.
  Command {
    visible: view.packages.length > 0
    text: {
      var lines = []
      for (var i = 0; i < view.packages.length; i++)
        lines.push(view.strings.t("missing.installCommand").arg(view.packages[i]))
      return lines.join("\n")
    }
  }

  Note { text: view.strings.t("missing.restart") }

  Command { text: view.strings.t("missing.restartCommand") }
}
