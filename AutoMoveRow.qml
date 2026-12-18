import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "AutoMove.js" as AutoMove

// One Slot in Auto move's settings: a box that says whether it is chosen,
// which pressing the row changes, and at the row's end its Stay, with the
// controls that shorten and lengthen it.
CursorSurface {
  id: row

  required property QtObject strings
  // Untrusted: typed by the user, or read from the state file.
  property string name: ""
  property bool checked: false
  property int minutes: AutoMove.DEFAULT_MINUTES
  property string fontFamily: Style.font.family

  // One highlight at a time: the row's, or a Stay control's.
  property bool shorterHovered: false
  property bool longerHovered: false

  signal toggled()
  signal minutesRequested(int minutes)

  hasCursor: hover.hovered && !shorterHovered && !longerHovered
  implicitHeight: Style.space(30)

  HoverHandler { id: hover }

  MouseArea {
    anchors.fill: parent
    cursorShape: Qt.PointingHandCursor
    onClicked: row.toggled()
  }

  BorderSurface {
    id: box
    anchors.left: parent.left
    anchors.leftMargin: Style.space(10)
    anchors.verticalCenter: parent.verticalCenter
    width: Style.space(16)
    height: Style.space(16)
    radius: Math.max(2, Style.cornerRadius / 2)
    color: row.checked ? Style.selectedFillFor(row.foreground, row.accent) : "transparent"
    borderSpec: Border.controlSpec(row.checked ? "selected" : "normal", row.foreground, row.accent)

    Text {
      textFormat: Text.PlainText
      anchors.centerIn: parent
      visible: row.checked
      text: "✓"
      color: Style.selectedStateColor(row.foreground, row.accent)
      font.family: row.fontFamily
      font.pixelSize: Math.round(box.height * 0.85)
      font.bold: true
    }
  }

  Text {
    textFormat: Text.PlainText
    anchors.left: box.right
    anchors.leftMargin: Style.space(10)
    anchors.right: stay.left
    anchors.rightMargin: Style.space(10)
    anchors.verticalCenter: parent.verticalCenter
    horizontalAlignment: Text.AlignLeft
    text: row.name
    color: row.foreground
    font.family: row.fontFamily
    font.pixelSize: Style.font.body
    elide: Text.ElideRight
    maximumLineCount: 1
  }

  // A press between or on a Stay control that cannot go further is not one on
  // the row.
  MouseArea {
    anchors.fill: stay
  }

  Row {
    id: stay
    anchors.right: parent.right
    anchors.rightMargin: Style.space(6)
    anchors.verticalCenter: parent.verticalCenter
    spacing: Style.space(2)

    PanelActionButton {
      anchors.verticalCenter: parent.verticalCenter
      iconText: "󰍴"
      tooltipText: row.strings.t("auto.shorterHint")
      enabled: row.minutes > AutoMove.MIN_MINUTES
      foreground: row.foreground
      fontFamily: row.fontFamily
      onHovered: function(isHovered) { row.shorterHovered = isHovered }
      onClicked: row.minutesRequested(AutoMove.stepMinutes(row.minutes, -1))
    }

    Text {
      id: minutesText
      textFormat: Text.PlainText
      anchors.verticalCenter: parent.verticalCenter
      // As wide as the longest Stay, so the controls stay put.
      width: Math.ceil(widest.width)
      horizontalAlignment: Text.AlignHCenter
      text: row.strings.tn("auto.minutes", row.minutes).arg(Commons.I18n.formatNumber(row.minutes))
      color: row.checked ? row.foreground : Qt.darker(row.foreground, 1.4)
      font.family: row.fontFamily
      font.pixelSize: Style.font.body

      TextMetrics {
        id: widest
        font: minutesText.font
        text: row.strings.tn("auto.minutes", AutoMove.MAX_MINUTES).arg(Commons.I18n.formatNumber(AutoMove.MAX_MINUTES))
      }
    }

    PanelActionButton {
      anchors.verticalCenter: parent.verticalCenter
      iconText: "󰐕"
      tooltipText: row.strings.t("auto.longerHint")
      enabled: row.minutes < AutoMove.MAX_MINUTES
      foreground: row.foreground
      fontFamily: row.fontFamily
      onHovered: function(isHovered) { row.longerHovered = isHovered }
      onClicked: row.minutesRequested(AutoMove.stepMinutes(row.minutes, 1))
    }
  }
}
