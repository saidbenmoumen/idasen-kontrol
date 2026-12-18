import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The panel's settings page, under the hero in place of what moves the Desk:
// the Slots, where pressing one edits it, then Auto move's settings.
Column {
  id: view

  required property QtObject strings
  // [{ name, heightMm }], lowest first. The names are untrusted.
  property var slots: []
  // Millimetres; 0 while the Height is not known.
  property real heightMm: 0
  // [{ name, enabled, minutes }], see AutoMove.js.
  property var autoMove: []
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property color urgent: Commons.Color.urgent
  property string fontFamily: Style.font.family

  signal addSlotRequested()
  signal editSlotRequested(string slotName)
  signal autoEnabledRequested(string slotName, bool enabled)
  signal autoMinutesRequested(string slotName, int minutes)

  spacing: Style.space(14)

  PanelSeparator { foreground: view.foreground }

  SlotList {
    width: parent.width
    strings: view.strings
    slots: view.slots
    heightMm: view.heightMm
    foreground: view.foreground
    accent: view.accent
    fontFamily: view.fontFamily
    onAddRequested: view.addSlotRequested()
    onEditRequested: function(slotName) { view.editSlotRequested(slotName) }
  }

  PanelSeparator { foreground: view.foreground }

  AutoMoveSettings {
    width: parent.width
    strings: view.strings
    slots: view.slots
    settings: view.autoMove
    foreground: view.foreground
    accent: view.accent
    urgent: view.urgent
    fontFamily: view.fontFamily
    onEnabledRequested: function(slotName, enabled) { view.autoEnabledRequested(slotName, enabled) }
    onMinutesRequested: function(slotName, minutes) { view.autoMinutesRequested(slotName, minutes) }
  }
}
