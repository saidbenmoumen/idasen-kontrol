# 08 — Panel: Slots

Status: resolved
Type: task
Blocked by: 07
Spec: `../spec.md` (Slots; Panel behaviour; stories 27–51)

## What

- **Slot** list in the connected view: rows with name and **Height** in whole centimetres, lowest first, scrolling when long, the current **Slot** highlighted, an edit control on each row, and a plus control.
- With no **Slots**: the plus with an "add your first **Slot**" hint.
- Pressing a row starts a **Glide** to that **Slot**; `1`–`9` trigger the first nine.
- Add form: name field, live **Height** in large digits, Save and Cancel. The **Desk** can be moved with its paddle or the panel's up and down while the form is open. Save is enabled only with a valid name and the **Desk** at rest, and saves the live **Height**. A taken name is reported.
- Edit form: name filled in, saved **Height** and live **Height** both shown, "Use current height", Save, Cancel, Delete (no confirmation). Save keeps the saved **Height** unless "Use current height" was pressed.
- In the forms, typing goes to the name field and the arrow keys still move the **Desk**; `j`/`k` and `1`–`9` type into the field.
- **Slots** persist through the store from ticket 06 and survive a shell restart.
- **Slot** names are untrusted plain text.

## Constraints

- Do not send movement commands to the real **Desk**.
- Do not edit the user's `shell.json` by hand or restart the user's shell.

## Done when

- `tests/look` (from ticket 07) renders, and the images have been looked at, for: no **Slots**, a few **Slots** with one current, many **Slots** (scrolling), a **Slot** name shaped like markup, add form (empty name, valid name, **Desk** moving), edit form, edit form with a name clash.
- `omarchy agent look plugin .` still reports no QML problems.
- `tests/run` exits 0.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `6a8d7c5`. Done. Added one store action, `editSlot`, so a rename and a Height change apply together or not at all. The add and edit forms have no key to open them.
