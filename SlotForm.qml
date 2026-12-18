import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "SlotModel.js" as SlotModel

// The form a Slot is added in, and edited in, shown under the live Height
// and the controls that move the Desk. A new Slot is saved at the live
// Height, so the Desk has to be at rest to save. An edited Slot keeps its
// Height unless "Use current height" is chosen, and that choice, like the
// new name, only takes effect on Save.
Column {
  id: form

  required property QtObject strings
  // [{ name, heightMm }]. The names are untrusted.
  property var slots: []
  // The name of the Slot being edited, or "" for a new one.
  property string slotName: ""
  // The name as typed. Set it to what the field is to start with.
  property alias name: field.text
  // Millimetres; 0 while the Height is not known.
  property real heightMm: 0
  property bool deskMoving: false
  // Save is to move the Slot to the live Height.
  property bool useCurrentHeight: false
  // Set when the Save or Delete that was asked for could not be done.
  property bool refused: false
  // A new Slot's empty name is not a mistake until something has been typed.
  property bool typed: false
  property color foreground: Commons.Color.foreground
  property color accent: Commons.Color.accent
  property color urgent: Commons.Color.urgent
  property string fontFamily: Style.font.family

  readonly property bool editing: slotName !== ""
  readonly property var slot: editing ? SlotModel.findSlot(slots, slotName) : null
  readonly property bool atRest: heightMm > 0 && !deskMoving
  readonly property bool savesLiveHeight: !editing || useCurrentHeight
  readonly property string nameProblem: SlotModel.validateName(slots, name, slotName)
  readonly property bool canSave: nameProblem === "" && (atRest || !savesLiveHeight)

  readonly property string problemText: {
    if (nameProblem === "taken") return strings.t("form.nameTaken")
    if (nameProblem === "too-long")
      return strings.tn("form.nameTooLong", SlotModel.MAX_NAME_LENGTH).arg(Commons.I18n.formatNumber(SlotModel.MAX_NAME_LENGTH))
    if (nameProblem === "empty" && (editing || typed)) return strings.t("form.nameEmpty")
    return refused ? strings.t("form.refused") : ""
  }
  // Shown when there is no problem to tell: why a Save that could otherwise
  // go ahead has to wait, or else the Height it will leave the Slot at.
  readonly property string noteText: {
    if (savesLiveHeight && nameProblem === "" && heightMm <= 0) return strings.t("form.waitingForHeight")
    if (savesLiveHeight && nameProblem === "" && deskMoving) return strings.t("form.waitingForRest")
    // The panel shows no other Height while a form is open.
    if (!editing) return heightMm > 0 ? strings.t("form.addNoteAt").arg(centimetres(heightMm)) : strings.t("form.addNote")
    if (useCurrentHeight && heightMm > 0) return strings.t("form.heightChanges").arg(centimetres(heightMm))
    return strings.t("form.heightKept").arg(centimetres(slot ? slot.heightMm : 0))
  }

  signal saveRequested(string name, bool useCurrentHeight)
  signal deleteRequested()
  signal canceled()

  function centimetres(mm) {
    return Commons.I18n.formatNumber(SlotModel.centimetres(mm))
  }

  function takeKeyboard() {
    field.forceActiveFocus()
    // To be typed over, while it is still the name the Slot has.
    if (name === slotName) field.selectAll()
  }

  function save() {
    if (canSave) saveRequested(name, editing && useCurrentHeight)
  }

  spacing: Style.space(10)

  // It may be deleted from another monitor's panel while it is edited here.
  onSlotChanged: if (editing && slot === null) canceled()

  PanelSectionHeader {
    width: parent.width
    horizontalAlignment: Text.AlignLeft
    text: form.strings.t(form.editing ? "form.editTitle" : "form.addTitle")
    foreground: form.foreground
    fontFamily: form.fontFamily
  }

  TextField {
    id: field
    width: parent.width
    focus: true
    placeholderText: form.strings.t("form.namePlaceholder")
    // Room to type past the limit and be told so, but not without end.
    maximumLength: SlotModel.MAX_NAME_LENGTH * 2
    foreground: form.foreground
    accent: form.accent
    font.family: form.fontFamily
    onTextEdited: {
      form.typed = true
      form.refused = false
    }
    onAccepted: form.save()
  }

  Item {
    width: parent.width
    visible: form.editing
    implicitHeight: useCurrent.implicitHeight

    Text {
      textFormat: Text.PlainText
      anchors.left: parent.left
      anchors.right: useCurrent.left
      anchors.rightMargin: Style.spacing.controlGap
      anchors.verticalCenter: parent.verticalCenter
      horizontalAlignment: Text.AlignLeft
      text: form.strings.t("form.savedHeight").arg(form.centimetres(form.slot ? form.slot.heightMm : 0))
      color: form.foreground
      font.family: form.fontFamily
      font.pixelSize: Style.font.body
      elide: Text.ElideRight
    }

    Button {
      id: useCurrent
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      // On whole pixels, so its edge meets the field's.
      width: Math.ceil(implicitWidth)
      text: form.strings.t("form.useCurrentHeight")
      tooltipText: form.strings.t("form.useCurrentHeightHint")
      bordered: true
      selected: form.useCurrentHeight
      // The choice can always be taken back.
      enabled: form.atRest || form.useCurrentHeight
      opacity: enabled ? 1 : 0.45
      foreground: form.foreground
      accent: form.accent
      fontFamily: form.fontFamily
      onClicked: {
        form.useCurrentHeight = !form.useCurrentHeight
        form.refused = false
      }
    }
  }

  Text {
    textFormat: Text.PlainText
    width: parent.width
    horizontalAlignment: Text.AlignLeft
    text: form.problemText !== "" ? form.problemText : form.noteText
    color: form.problemText !== "" ? form.urgent : Qt.darker(form.foreground, 1.5)
    font.family: form.fontFamily
    font.pixelSize: Style.font.bodySmall
    wrapMode: Text.WordWrap
  }

  Row {
    id: actions

    readonly property int count: form.editing ? 3 : 2
    readonly property real each: Math.floor((width - spacing * (count - 1)) / count)
    // The last button takes what the rounding left over.
    readonly property real last: width - (each + spacing) * (count - 1)

    width: parent.width
    spacing: Style.spacing.controlGap

    Button {
      width: actions.each
      visible: form.editing
      text: form.strings.t("form.delete")
      bordered: true
      foreground: form.urgent
      accent: form.urgent
      fontFamily: form.fontFamily
      onClicked: form.deleteRequested()
    }

    Button {
      width: actions.each
      text: form.strings.t("form.cancel")
      tooltipText: form.strings.t("form.cancelHint")
      bordered: true
      foreground: form.foreground
      accent: form.accent
      fontFamily: form.fontFamily
      onClicked: form.canceled()
    }

    Button {
      width: actions.last
      text: form.strings.t("form.save")
      tooltipText: form.strings.t("form.saveHint")
      bordered: true
      enabled: form.canSave
      opacity: enabled ? 1 : 0.45
      foreground: form.foreground
      accent: form.accent
      fontFamily: form.fontFamily
      onClicked: form.save()
    }
  }
}
