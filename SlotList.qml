import QtQuick
import QtQuick.Controls
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel

// The Slots, lowest first, under a heading that carries the control to add
// one. The list scrolls once it is longer than a handful of rows.
Column {
  id: list

  required property QtObject strings
  // [{ name, heightMm }], in the order to show them.
  property var slots: []
  // Millimetres; 0 while the Height is not known, when no Slot can be
  // glided to either.
  property real heightMm: 0
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property string fontFamily: Style.font.family

  // "" or the name of the Slot the Desk is at.
  readonly property string currentName: {
    var slot = heightMm > 0 ? SlotModel.currentSlot(slots, heightMm) : null
    return slot ? slot.name : ""
  }

  signal glideRequested(string slotName)
  signal addRequested()
  signal editRequested(string slotName)

  spacing: Style.space(8)

  Item {
    width: parent.width
    implicitHeight: Math.max(title.implicitHeight, add.implicitHeight)

    PanelSectionHeader {
      id: title
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      text: list.strings.t("slots.title")
      foreground: list.foreground
      fontFamily: list.fontFamily
    }

    PanelActionButton {
      id: add
      anchors.right: parent.right
      // Over the rows' edit controls.
      anchors.rightMargin: Style.space(6) + rows.anchors.rightMargin
      anchors.verticalCenter: parent.verticalCenter
      iconText: "󰐕"
      tooltipText: list.strings.t("slots.addHint")
      foreground: list.foreground
      fontFamily: list.fontFamily
      onClicked: list.addRequested()
    }
  }

  Text {
    textFormat: Text.PlainText
    width: parent.width
    visible: list.slots.length === 0
    horizontalAlignment: Text.AlignLeft
    text: list.strings.t("slots.empty")
    color: Qt.darker(list.foreground, 1.5)
    font.family: list.fontFamily
    font.pixelSize: Style.font.bodySmall
    wrapMode: Text.WordWrap
  }

  Flickable {
    id: scroller
    width: parent.width
    height: Math.min(contentHeight, Style.space(185))
    visible: list.slots.length > 0
    contentWidth: width
    contentHeight: rows.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height
    // A list that got shorter must not stay scrolled past its end.
    onContentHeightChanged: returnToBounds()

    // Kept on show, and clear of the rows, while there is more to scroll to.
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
        model: list.slots

        SlotRow {
          required property var modelData
          required property int index

          width: rows.width
          strings: list.strings
          name: modelData.name
          heightMm: modelData.heightMm
          keyText: index < 9 ? String(index + 1) : ""
          pressable: list.heightMm > 0
          current: modelData.name === list.currentName
          foreground: list.foreground
          accent: list.accent
          fontFamily: list.fontFamily
          onGlideRequested: list.glideRequested(modelData.name)
          onEditRequested: list.editRequested(modelData.name)
        }
      }
    }
  }
}
