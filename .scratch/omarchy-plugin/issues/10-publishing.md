# 10 — Publishing: README, missing dependency, final checks

Status: resolved
Type: task
Blocked by: 09
Spec: `../spec.md` (stories 57–61; Testing Decisions → Plugin checks, By hand; Further Notes)

## What

- When the helper reports a missing Python binding (ticket 05), the panel shows a clear message naming the package to install, in place of the controls.
- `README.md`: what it is, requirements (Omarchy version, the system Python bindings by package name), installing with `omarchy plugin add`, **Pairing** in Omarchy's Bluetooth panel, using the panel and its keys, **Slots**, Hyprland binding examples for `slot <name>`, `stop` and `toggle`, the development install by symlink, running the tests, and a "by hand" checklist copied from the spec's Testing Decisions. Use the glossary's terms. State that no licence has been chosen yet; do not add one.
- Check every string in the QML goes through the catalogue and that nothing is left untranslated or hard-coded.
- The README also says: hotkeys only work while the widget is on the bar; **Slots** live in a state file and survive disabling the plugin; with automatic connecting on, a disconnect made in Omarchy's Bluetooth panel is undone, so use the plugin's Disconnect.
- Render every state listed under "Plugin checks" in the spec with `tests/look` (panel) and `omarchy agent look plugin` (bar icon), look at each image, and fix what is wrong, including one right-to-left render.
- Remove anything left over that the plugin does not use.

## Constraints

- Do not send movement commands to the real **Desk**.
- Do not edit the user's `shell.json` or restart the user's shell.

## Done when

- `tests/run` exits 0 and `omarchy plugin validate .` passes.
- The README's commands have each been checked against what the plugin really answers.
- A short report lists each rendered state and what, if anything, was fixed.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `47a61fe`. Done. Installing with `omarchy plugin add` needs this branch on the default branch first. No licence chosen.
