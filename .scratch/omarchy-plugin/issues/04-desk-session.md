# 04 — Desk session

Status: resolved
Type: task
Blocked by: 02
Spec: `../spec.md` (Modules → Desk session; Helper contract; Desk protocol; Testing Decisions → Desk session)

## What

The deep module, in `helper/`. It owns the movement rules and is driven only through line commands in and JSON events out. It reaches the **Desk** through a small link interface (write to a characteristic, subscribe to **Height** and configuration notifications, read **Height**) and takes its clock and timers from the outside, so tests control time. It imports no D-Bus or GLib code.

- On start: query the base height, read the **Height**, and emit the **Desk**'s identity and base. Fall back to 620 mm if the base query gets no reply within a bounded wait.
- Emit **Height** and whether the **Desk** is moving whenever a frame arrives.
- **Nudge** up/down: one move command, no stop.
- **Hold** up/down: repeat the move command while hold commands keep arriving; stop on release, and stop if the heartbeat lapses.
- **Glide** to a **Height**: clamp to the travel, wake then stop on the move characteristic, then repeat the target at an interval well under the **Desk**'s self-stop window until arrival. Emit started, then exactly one of arrived, cancelled or stalled.
- A **Glide** is cancelled by stop, by a **Hold** or **Nudge**, and by a second **Glide** (which then starts).
- A **Glide** ends as stalled after a bounded number of recoveries when the **Desk** reports zero speed away from the target.
- Stop: ends any movement.
- End of input: stop any movement, then finish.
- Unknown or malformed commands produce an error event and change nothing.
- Never write the **Desk**'s user id or any stored setting.

Define the command and event vocabulary in this ticket and document it in a short docstring at the top of the module; tickets 05 and 06 build on it.

## Done when

- `tests/test_desk_session.py` drives the session through commands and events against a fake link with a controllable clock, and covers every behaviour listed under "Desk session" in the spec's Testing Decisions. Tests assert on events and on bytes written, not on internal state.
- The tests pass under both `/usr/bin/python3` and plain `python3`.
- `tests/run` exits 0.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `b5d2c47`. Done. Code review later changed stall detection to elapsed time, added a no-progress bound to a Glide, and added a Height re-read when the Desk goes quiet while moving (`4a2a2fe`).
