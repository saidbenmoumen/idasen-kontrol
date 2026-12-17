# 06 — Desk store and connection

Status: ready-for-agent
Type: task
Blocked by: 03, 05
Spec: `../spec.md` (Modules → Desk store; Connection; Slots storage; Bar stories 1–7; Pairing and connecting stories 10–16; Further Notes → Storage risk, Sticky disconnect risk)

## What

The shared state behind every monitor's copy of the widget, plus the bar icon that reflects it. No panel body yet beyond what is needed to see it work.

- **Desk store**: a shared `.pragma library` with one leader that owns the helper process, following the Shure MV7+ plugin's store. It holds: whether a **Desk** is **Paired**, connection state, **Desk** name, **Height**, whether it is moving, **Glide** state, the **Slot** list, the "stay disconnected" flag, and the helper's last error.
- **Helper ownership**: the leader runs discovery, starts serve mode when the **Desk** is connected, feeds commands over standard input, applies events, and lets the helper end on disconnect. Leadership hands over cleanly when the leading copy goes away. Never two helpers at once.
- **Connection**: pair and connection state come from `Quickshell.Bluetooth`. With the flag clear, **Connect** at shell start and after a drop. Disconnect cancels movement, disconnects and sets the flag; Connect clears it. Follow the research verdict in `sticky-disconnect.md` for what to do when BlueZ reconnects by itself.
- **Persistence**: **Slots** and the flag are stored as the research verdict in `storage.md` directs (the plugin's `shell.json` entry, or the state file if that entry is not safe). Every copy of the widget sees a change at once.
- **Store actions** the panel and hotkeys will call: connect, disconnect, hold up/down heartbeat, release, nudge up/down, stop, glide to a **Slot**, add/rename/re-set/delete a **Slot**.
- **Bar**: icon always present, dimmed while disconnected; tooltip shows the **Desk** name and **Height** in whole centimetres when connected and the state otherwise. No notification on disconnect.
- All text through the shell's translations component from an English catalogue; numbers through the shell's number formatter.

## Constraints

- Do not send movement commands to the real **Desk**. Reading the live **Height** through the running plugin is fine.
- Do not edit the user's `~/.config/omarchy/shell.json` or restart the user's shell. Use `omarchy agent look plugin` for rendering.

## Done when

- No new test seam: the spec's agreed seams are the session, the codec and the **Slot** model. The store is checked by rendering and by running it against a fake helper (a script that prints recorded events), not by unit tests.
- Renders with `omarchy agent look plugin` for: not **Paired**, disconnected (dimmed), connected (tooltip text checked via properties).
- `tests/run` exits 0.
