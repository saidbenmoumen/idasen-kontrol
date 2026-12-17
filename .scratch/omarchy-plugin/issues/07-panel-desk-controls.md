# 07 — Panel: connecting, reading and moving

Status: resolved
Type: task
Blocked by: 06
Spec: `../spec.md` (Panel behaviour; stories 8–9, 12–15, 17–26)

## What

The panel body for everything except **Slots**, built from Omarchy's kit on the keyboard panel.

- Not-**Paired** view: says to **Pair** the **Desk**, with a button that opens Omarchy's Bluetooth panel.
- Disconnected view: state and a Connect control.
- Connected view: **Desk** name, **Height** in whole centimetres in large digits updating live, up and down, Stop, Disconnect.
- Up and down, by pointer and by keys (arrows or `j`/`k`): a press shorter than the hold threshold is a **Nudge**; a longer press is a **Hold** that sends the heartbeat while pressed and releases on release. Key auto-repeat must not turn one press into many **Nudges**.
- A key for Stop.
- Closing the panel or losing focus ends a **Hold** and leaves a **Glide** running. A focus loss delivers no key release, so it must be handled explicitly (`plugin-authoring.md` §5: the kit's key catcher has no release signal and fires on auto-repeat, and kit buttons only emit `clicked`, so hold-to-move needs its own input handling).
- The views live in their own QML files that take plain properties and emit signals; `Panel.qml` stays the thin shell that owns the bar icon, the keyboard panel and the store. This is what makes them renderable offscreen.
- Add `tests/look`: a script that renders each named panel state offscreen to an image (the harness in `dev-and-test.md` §2), so tickets 08 and 10 can add states. It must not open anything on the user's screen and is not part of `tests/run`.
- The Bluetooth panel is opened with `omarchy-shell shell summon omarchy.bluetooth` as an argument list (`plugin-authoring.md` §9).
- Right-to-left layouts mirror. All text is plain text from the catalogue; the **Desk** name is untrusted input.

## Constraints

- Do not send movement commands to the real **Desk**; movement is checked by hand later.
- Do not edit the user's `shell.json` or restart the user's shell.

## Done when

- `tests/look` renders, and the images have been looked at, for: not **Paired**, disconnected, connected at rest, connected and moving, and a **Desk** name shaped like markup.
- `omarchy agent look plugin .` still reports no QML problems.
- No new test seam (see the spec's Testing Decisions); this ticket is checked by rendering.
- `tests/run` exits 0.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `259d7ee`. Done. Real key events, focus loss in the real panel and "Open Bluetooth" are on the by-hand checklist in the README.
