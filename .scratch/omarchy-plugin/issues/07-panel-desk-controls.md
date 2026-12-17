# 07 — Panel: connecting, reading and moving

Status: ready-for-agent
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
- Closing the panel or losing focus ends a **Hold** and leaves a **Glide** running.
- Right-to-left layouts mirror. All text is plain text from the catalogue; the **Desk** name is untrusted input.

## Constraints

- Do not send movement commands to the real **Desk**; movement is checked by hand later.
- Do not edit the user's `shell.json` or restart the user's shell.

## Done when

- `omarchy agent look plugin` renders, and the images have been looked at, for: not **Paired**, disconnected, connected at rest, connected and moving.
- No new test seam (see the spec's Testing Decisions); this ticket is checked by rendering.
- `tests/run` exits 0.
