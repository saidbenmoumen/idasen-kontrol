import QtQuick
import qs.Commons
import qs.Commons as Commons
import "SlotModel.js" as SlotModel

// The Height in whole centimetres, in large digits.
Item {
  id: readout

  required property QtObject strings
  // Millimetres; 0 while the Height is not known.
  property real heightMm: 0
  property color foreground: Commons.Color.foreground
  property string fontFamily: Style.font.family

  readonly property bool known: heightMm > 0

  implicitWidth: row.implicitWidth
  implicitHeight: row.implicitHeight

  Row {
    id: row
    spacing: Style.space(6)
    // A reading and its unit keep their order in a right-to-left layout too,
    // as they do in the weather panel.
    LayoutMirroring.enabled: false

    Text {
      id: digits
      textFormat: Text.PlainText
      text: readout.known
        ? Commons.I18n.formatNumber(SlotModel.centimetres(readout.heightMm))
        : readout.strings.t("panel.heightUnknown")
      color: readout.foreground
      opacity: readout.known ? 1 : 0.45
      font.family: readout.fontFamily
      // Larger than the scale's largest, as the weather panel's temperature is.
      font.pixelSize: Style.font.displayLarge * 2
      font.bold: readout.known
    }

    Text {
      textFormat: Text.PlainText
      anchors.baseline: digits.baseline
      text: readout.strings.t("panel.heightUnit")
      color: Qt.darker(readout.foreground, 1.4)
      opacity: digits.opacity
      font.family: readout.fontFamily
      font.pixelSize: Style.font.display
    }
  }
}
