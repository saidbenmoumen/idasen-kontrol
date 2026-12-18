# 09 — Shell commands for hotkeys

Status: resolved
Type: task
Blocked by: 08
Spec: `../spec.md` (Shell commands; stories 52–56)

## What

- The plugin answers its own IPC target, named after the plugin id, instead of the panel base's default handler. Exactly one copy answers when there are several monitors.
- Methods: `open`, `close`, `toggle`, `slot <name>`, `stop`.
- `slot <name>` matches ignoring case and starts a **Glide** without opening the panel. Names with spaces work.
- A command that cannot act sends one desktop notification: unknown **Slot** name, or **Desk** not connected. Nothing else in the plugin sends notifications.

- The IPC target is the fixed plugin id, never built from `moduleName`, and is not registered in preview mode (`plugin-authoring.md` §8 covers the mechanism and the one-copy-per-monitor issue).

## Constraints

- The IPC handler cannot be exercised without loading the plugin into a shell, which agents must not do to the user's running shell. Verify the handler's wiring by reading it against the first-party precedent, and leave the live `omarchy-shell` calls to the by-hand checklist.

- Do not send movement commands to the real **Desk**. `slot` may be exercised only with an unknown name or against a fake; `stop` on a resting **Desk** is fine.
- Do not edit the user's `shell.json` or restart the user's shell.

## Done when

- Name matching goes through the **Slot** model's lookup, which is already tested (extend `tests/test_slots.js` if surrounding spaces or case are not yet covered). No new test seam.
- The handler declares the five methods with the names exactly as in the spec, and `omarchy agent look plugin .` reports no QML problems.
- `tests/run` exits 0.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `9c30934`. Done. Verified in an isolated shell instance with stand-ins; the live `omarchy-shell` calls are on the by-hand checklist in the README.
