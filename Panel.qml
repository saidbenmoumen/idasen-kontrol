import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

Panel {
  id: root
  moduleName: "saidbenmoumen.idasen-kontrol"

  // `omarchy agent look plugin` runs the widget under this name and without
  // a bar. There the Desk, the helper and the state file are left alone, and
  // the properties below are set from outside.
  readonly property bool previewMode: moduleName === "preview"

  // The Desk store's state: see DeskStoreMember.
  property alias deskPaired: store.deskPaired
  property alias deskConnected: store.deskConnected
  property alias deskConnecting: store.deskConnecting
  property alias deskName: store.deskName
  property alias heightMm: store.heightMm
  property alias deskMoving: store.deskMoving
  property alias glideState: store.glideState
  property alias glideTargetMm: store.glideTargetMm
  property alias slots: store.slots
  property alias stayDisconnected: store.stayDisconnected
  property alias helperError: store.helperError
  property alias missingPackages: store.missingPackages

  readonly property string tooltipText: {
    if (!deskConnected) {
      if (!deskPaired) return strings.t("bar.notPaired")
      return strings.t(deskConnecting ? "bar.connecting" : "bar.disconnected")
    }
    var name = deskName !== "" ? deskName : strings.t("desk.name")
    if (heightMm <= 0) return name
    // The name goes in last: it is the Desk's to choose, and may hold a "%1".
    return strings.t("bar.connected").arg(Commons.I18n.formatNumber(Math.round(heightMm / 10))).arg(name)
  }

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  DeskStoreMember {
    id: store
    live: !root.previewMode
  }

  BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: "󱈹"
    dimmed: !root.deskConnected
    tooltipText: root.tooltipText
    onPressed: root.toggle()
  }

  KeyboardPanel {
    id: panel
    anchorItem: button
    owner: root
    bar: root.bar
    open: root.opened
    focusTarget: panel.loadedContent
    contentWidth: panel.fittedContentWidth(Style.space(320))
    contentHeight: panel.fittedContentHeight(panel.loadedContentHeight)

    content: PanelKeyCatcher {
      anchors.fill: parent
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }
    }
  }
}
