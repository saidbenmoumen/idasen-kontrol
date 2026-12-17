# 05 — BlueZ link and the helper executable

Status: resolved
Type: task
Blocked by: 04
Spec: `../spec.md` (Modules → BlueZ link; Helper contract; Further Notes → Python dependency)

## What

- **BlueZ link** in `helper/`: the only code that imports the D-Bus and GLib bindings, imported lazily. It implements the link interface from ticket 04 against the real **Desk**: finds the characteristics by UUID under the device, writes, reads, subscribes to notifications, and reports the device disconnecting.
- **Helper executable** in `helper/`, with a `#!/usr/bin/python3` shebang and the executable bit:
  - a one-shot discovery mode that prints, as one JSON line, the **Paired** device advertising the Linak service (address, name, connected), or an explicit "none" result;
  - a serve mode for one device that wires standard input lines and standard output JSON lines to the session on a GLib main loop, sleeps on D-Bus signals without polling, and exits when the **Desk** disconnects or standard input closes (stopping any movement first).
- When the D-Bus or GLib binding cannot be imported, both modes emit one machine-readable error naming the missing package and exit non-zero. Ticket 10 turns that into the panel message.
- Output is line-buffered so the shell sees each event immediately.

## Constraints

- Working probe scripts and how they talk to BlueZ: see the research notes (`probe-scripts.md`).
- Checks against the real **Desk** are read-only in this ticket: discovery, serve start-up, the identity/base event, **Height** events, clean exit on end of input. Do **not** send any movement command to the real **Desk**; movement is verified by hand later.
- Only one process should hold the **Desk**'s notifications at a time. Do not leave a helper running.

## Done when

- Discovery prints the real **Desk** ("Desk 0936").
- Serve mode against the real **Desk** prints the identity event with base 625.0 mm and a **Height** event, then exits cleanly when standard input closes.
- The missing-binding path is covered by a test that needs no **Desk** (for example by running with the bindings made unimportable).
- `tests/run` exits 0, still without needing a **Desk** or the bindings.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `0486e8d`. Done. Checked read-only against the real Desk (discovery, identity, base 625.0 mm, Height, clean exit). A disconnect while serving and the link-failure path were exercised only against a fake BlueZ on a private bus.
