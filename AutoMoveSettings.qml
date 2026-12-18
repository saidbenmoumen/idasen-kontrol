import QtQuick
import QtQuick.Controls
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "AutoMove.js" as AutoMove

// Auto move's settings: which Slots it goes between, and how long it stays at
// each. Under the heading, what it does, or in the urgent colour why it cannot
// run yet. A change is asked for as soon as it is made.
Column {
  id: section

  required property QtObject strings
  // [{ name, heightMm }], in the order to show them. The names are untrusted.
  property var slots: []
  // [{ name, enabled, minutes }], see AutoMove.js.
  property var settings: []
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property color urgent: Commons.Color.urgent
  property string fontFamily: Style.font.family

  readonly property string problem: AutoMove.problem(settings, slots)
  // With a single Slot there is nothing to choose between.
  readonly property bool choosing: problem !== "few-slots"

  signal enabledRequested(string slotName, bool enabled)
  signal minutesRequested(string slotName, int minutes)

  spacing: Style.space(8)

  PanelSectionHeader {
    width: parent.width
    horizontalAlignment: Text.AlignLeft
    text: section.strings.t("auto.title")
    foreground: section.foreground
    fontFamily: section.fontFamily
  }

  Text {
    textFormat: Text.PlainText
    width: parent.width
    horizontalAlignment: Text.AlignLeft
    text: section.strings.t(section.problem === "few-slots" ? "auto.fewSlots"
      : section.problem === "few-steps" ? "auto.fewSteps"
      : "auto.note")
    color: section.problem !== "" ? section.urgent : Qt.darker(section.foreground, 1.5)
    font.family: section.fontFamily
    font.pixelSize: Style.font.bodySmall
    wrapMode: Text.WordWrap
  }

  Flickable {
    id: scroller
    width: parent.width
    height: Math.min(contentHeight, Style.space(185))
    visible: section.choosing
    contentWidth: width
    contentHeight: rows.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height
    onContentHeightChanged: returnToBounds()

    ScrollBar.vertical: ScrollBar {
      id: scrollBar
      policy: scroller.interactive ? ScrollBar.AlwaysOn : ScrollBar.AlwaysOff
    }

    Column {
      id: rows
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.rightMargin: scroller.interactive ? scrollBar.width : 0
      spacing: Style.space(4)

      Repeater {
        model: section.choosing ? section.slots : []

        AutoMoveRow {
          required property var modelData
          readonly property var setting: AutoMove.settingFor(section.settings, modelData.name)

          width: rows.width
          strings: section.strings
          name: modelData.name
          checked: setting.enabled
          minutes: setting.minutes
          foreground: section.foreground
          accent: section.accent
          fontFamily: section.fontFamily
          onToggled: section.enabledRequested(modelData.name, !setting.enabled)
          onMinutesRequested: function(minutes) { section.minutesRequested(modelData.name, minutes) }
        }
      }
    }
  }
}
