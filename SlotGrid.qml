import QtQuick
import QtQuick.Controls
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel

// The Slots on the panel's first page, lowest first, two to a row: pressing
// one asks for a Glide there. They are added and edited in the settings. The
// grid scrolls once it is longer than a handful of rows. The heading has room
// at its end for what Auto move does next.
Column {
  id: grid

  required property QtObject strings
  // [{ name, heightMm }], in the order to show them.
  property var slots: []
  // "" or what Auto move does next. Untrusted: it may carry a Slot's name.
  property string autoText: ""
  // Millimetres; 0 while the Height is not known, when no Slot can be
  // glided to.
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

  spacing: Style.space(8)

  Item {
    width: parent.width
    implicitHeight: Math.max(title.implicitHeight, autoNote.implicitHeight)

    PanelSectionHeader {
      id: title
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      text: grid.strings.t("slots.title")
      foreground: grid.foreground
      fontFamily: grid.fontFamily
    }

    Text {
      id: autoNote
      textFormat: Text.PlainText
      anchors.left: title.right
      anchors.leftMargin: Style.space(12)
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      visible: grid.autoText !== ""
      horizontalAlignment: Text.AlignRight
      text: "󰁪  " + grid.autoText
      color: Qt.darker(grid.foreground, 1.4)
      font.family: grid.fontFamily
      font.pixelSize: Style.font.bodySmall
      elide: Text.ElideMiddle
      maximumLineCount: 1
    }
  }

  Text {
    textFormat: Text.PlainText
    width: parent.width
    visible: grid.slots.length === 0
    horizontalAlignment: Text.AlignLeft
    text: grid.strings.t("slots.emptyHome")
    color: Qt.darker(grid.foreground, 1.5)
    font.family: grid.fontFamily
    font.pixelSize: Style.font.bodySmall
    wrapMode: Text.WordWrap
  }

  Flickable {
    id: scroller
    width: parent.width
    height: Math.min(contentHeight, Style.space(172))
    visible: grid.slots.length > 0
    contentWidth: width
    contentHeight: cells.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height
    // A grid that got shorter must not stay scrolled past its end.
    onContentHeightChanged: returnToBounds()

    // Kept on show, and clear of the buttons, while there is more to scroll to.
    ScrollBar.vertical: ScrollBar {
      id: scrollBar
      policy: scroller.interactive ? ScrollBar.AlwaysOn : ScrollBar.AlwaysOff
    }

    Grid {
      id: cells

      readonly property real cellWidth: Math.floor((width - columnSpacing) / 2)

      anchors.left: parent.left
      anchors.right: parent.right
      anchors.rightMargin: scroller.interactive ? scrollBar.width : 0
      columns: 2
      columnSpacing: Style.spacing.controlGap
      rowSpacing: Style.spacing.controlGap

      Repeater {
        model: grid.slots

        SlotButton {
          required property var modelData

          width: cells.cellWidth
          strings: grid.strings
          name: modelData.name
          heightMm: modelData.heightMm
          current: modelData.name === grid.currentName
          enabled: grid.heightMm > 0
          foreground: grid.foreground
          accent: grid.accent
          fontFamily: grid.fontFamily
          onClicked: grid.glideRequested(modelData.name)
        }
      }
    }
  }
}
