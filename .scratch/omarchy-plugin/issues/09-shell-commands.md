# 09 — Shell commands for hotkeys

Status: ready-for-agent
Type: task
Blocked by: 08
Spec: `../spec.md` (Shell commands; stories 52–56)

## What

- The plugin answers its own IPC target, named after the plugin id, instead of the panel base's default handler. Exactly one copy answers when there are several monitors.
- Methods: `open`, `close`, `toggle`, `slot <name>`, `stop`.
- `slot <name>` matches ignoring case and starts a **Glide** without opening the panel. Names with spaces work.
- A command that cannot act sends one desktop notification: unknown **Slot** name, or **Desk** not connected. Nothing else in the plugin sends notifications.

## Constraints

- Do not send movement commands to the real **Desk**. `slot` may be exercised only with an unknown name or against a fake; `stop` on a resting **Desk** is fine.
- Do not edit the user's `shell.json` or restart the user's shell.

## Done when

- Name matching goes through the **Slot** model's lookup, which is already tested (extend `tests/test_slots.js` if surrounding spaces or case are not yet covered). No new test seam.
- `omarchy-shell saidbenmoumen.idasen-kontrol <method>` answers for each of the five methods, with the method names exactly as in the spec.
- `tests/run` exits 0.
