import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The shell.qml of the scratch Quickshell that tests/look runs offscreen. It
// builds each state's view on a card drawn like the keyboard panel's, saves
// the card as an image, and goes on to the next.
ShellRoot {
  id: root

  readonly property string plugin: "file://" + Quickshell.env("LOOK_PLUGIN")
  readonly property string out: Quickshell.env("LOOK_OUT")
  // [{ name, view, width, rightToLeft, props }]
  readonly property var states: JSON.parse(Quickshell.env("LOOK_STATES") || "[]")
  property int index: -1
  property Item view: null

  Translations { id: strings; directory: root.plugin + "/i18n" }

  FloatingWindow {
    implicitWidth: 1000
    implicitHeight: 1400
    color: Commons.Color.background

    BorderSurface {
      id: card
      width: Style.space(320)
      height: (root.view ? root.view.implicitHeight : 0) + contentTopInset + contentBottomInset
      color: Commons.Color.popups.background
      borderSpec: Border.surfaceSpec("popups", "border", Commons.Color.popups.border, Math.max(1, Style.space(2)))
      padding: Style.spacing.popupPadding
      radius: Style.cornerRadius

      Item {
        id: holder
        x: card.contentLeftInset
        y: card.contentTopInset
        width: card.width - card.contentLeftInset - card.contentRightInset
        height: card.height - card.contentTopInset - card.contentBottomInset
        LayoutMirroring.childrenInherit: true
      }
    }
  }

  // A time in a state is written "now+<milliseconds>", as the image is made
  // at a time the state cannot know.
  function fromNow(value) {
    var match = typeof value === "string" ? /^now\+(\d+)$/.exec(value) : null
    return match ? Date.now() + Number(match[1]) : value
  }

  function fail(reason) {
    console.log("LOOK_FAILED " + states[index].name + ": " + reason)
    next()
  }

  function next() {
    if (view) view.destroy()
    view = null
    index++
    if (index >= states.length) {
      Qt.quit()
      return
    }
    var look = states[index]
    card.width = Style.space(look.width || 320)
    holder.LayoutMirroring.enabled = look.rightToLeft === true
    var component = Qt.createComponent(plugin + "/" + (look.view || "DeskView.qml"))
    if (component.status !== Component.Ready) return fail(component.errorString())
    var props = { strings: strings }
    for (var key in look.props || {}) props[key] = fromNow(look.props[key])
    view = component.createObject(holder, props)
    if (!view) return fail(component.errorString())
    for (var name in props)
      if (!(name in view)) return fail("the view has no property " + name)
    view.anchors.fill = holder
    settle.restart()
  }

  Timer {
    id: settle
    interval: 500
    onTriggered: {
      var name = root.states[root.index].name
      var grabbing = card.grabToImage(function(result) {
        if (result.saveToFile(root.out + "/" + name + ".png")) console.log("LOOK_SAVED " + name)
        else console.log("LOOK_FAILED " + name + ": could not save the image")
        root.next()
      })
      if (!grabbing) root.fail("could not grab the card")
    }
  }

  Timer {
    interval: 500
    running: true
    onTriggered: root.next()
  }
}
