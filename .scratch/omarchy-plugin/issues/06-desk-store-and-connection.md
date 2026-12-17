# 06 — Desk store and connection

Status: resolved
Type: task
Blocked by: 03, 05
Spec: `../spec.md` (Modules → Desk store; Connection; Slots storage; Bar stories 1–7; Pairing and connecting stories 10–16; Further Notes → Storage risk, Sticky disconnect risk)

## What

The shared state behind every monitor's copy of the widget, plus the bar icon that reflects it. No panel body yet beyond what is needed to see it work.

- **Desk store**: a shared `.pragma library` with one leader that owns the helper process, following the Shure MV7+ plugin's store. It holds: whether a **Desk** is **Paired**, connection state, **Desk** name, **Height**, whether it is moving, **Glide** state, the **Slot** list, the "stay disconnected" flag, and the helper's last error.
- **Helper ownership**: the leader runs discovery, starts serve mode when the **Desk** is connected, feeds commands over standard input, applies events, and lets the helper end on disconnect. Leadership hands over cleanly when the leading copy goes away. Never two helpers at once.
- **Connection**: pair and connection state come from `Quickshell.Bluetooth`. With the flag clear, **Connect** at shell start and after a drop. Disconnect cancels movement, sets and persists the flag, then disconnects; Connect clears it. Research (`sticky-disconnect.md`, "Recommendation") found BlueZ never reconnects this **Desk** by itself, so:
  - reconnecting is the plugin's job, with a backoff retry that runs only while the **Desk** should be connected and is not, and never stacks calls while a connect is in progress;
  - the first auto-connect waits until the stored flag has loaded;
  - only the leader acts;
  - if the **Desk** becomes connected while the flag is set (the user connected it elsewhere), show it connected and run the helper, do not disconnect it, and leave the flag set.
- **Persistence**: research (`storage.md`) found the plugin's `shell.json` entry is deleted by disabling the plugin, removing the widget from the bar and `omarchy bar defaults`, so the spec's fallback applies: **Slots** and the flag live in one state file, `state.json` under the shell's state directory in a folder named after the plugin id (a fixed id, never `moduleName`). The shared store is the in-memory truth and the leader owns the file; a missing or malformed file reads as no **Slots** and flag clear. Every copy of the widget sees a change at once.
- **Preview**: `omarchy agent look plugin` runs the real widget with `moduleName: "preview"` and no `bar`. In that mode start no helper, make no Bluetooth calls and write no file, and guard every `bar.` access. The state the bar icon shows must be reachable through plain writable root properties so `--set` can drive it.
- **Store actions** the panel and hotkeys will call: connect, disconnect, hold up/down heartbeat, release, nudge up/down, stop, glide to a **Slot**, add/rename/re-set/delete a **Slot**.
- **Bar**: icon always present, dimmed while disconnected; tooltip shows the **Desk** name and **Height** in whole centimetres when connected and the state otherwise. No notification on disconnect.
- All text through the shell's translations component from an English catalogue; numbers through the shell's number formatter.

## Constraints

- Do not send movement commands to the real **Desk**. Reading the live **Height** through the running plugin is fine.
- Do not edit the user's `~/.config/omarchy/shell.json`, install the plugin, or restart the user's shell. Use `omarchy agent look plugin` for the bar icon, and an offscreen Quickshell (`dev-and-test.md` §2, `harness/`) to run the store against a fake helper and a scratch state directory.
- Do not disconnect or connect the real **Desk** from this ticket's code while testing; the connection rules are exercised against the fake.

## Done when

- No new test seam: the spec's agreed seams are the session, the codec and the **Slot** model. The store is checked by rendering and by running it against a fake helper (a script that prints recorded events), not by unit tests.
- Bar icon renders with `omarchy agent look plugin --set …` for: not **Paired**, disconnected (dimmed), connected; the images have been looked at and the run reports no QML problems.
- In an offscreen Quickshell with a fake helper: events reach the store, a command reaches the fake's standard input, a saved **Slot** lands in the scratch state file and is read back on the next start, and a malformed state file is tolerated.
- `tests/run` exits 0.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `bb41583`. Done. Verified against a fake helper and a scratch state directory, never the real helper or real Bluetooth.
