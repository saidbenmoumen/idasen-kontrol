# Idasen Kontrol as an Omarchy plugin

Status: ready-for-agent

## Problem Statement

Idasen Kontrol is a rough Electron app from a few years ago for controlling an IKEA Idasen standing **Desk** from the PC. It is a separate window that has to be launched, it does not follow the desktop theme, and parts of it never worked:

- The **Height** only appears after the **Desk** has been moved once.
- Sending the **Desk** to a saved **Height** creeps in small jerky steps and cannot be interrupted.
- Auto-move is permanently disabled.
- Empty **Slots** are all labelled "#1", and a **Slot** saved at the lowest **Height** reads as empty.
- There are exactly four unnamed **Slots**.
- The "Connect" action goes through a browser device chooser.

The user runs Omarchy and wants the **Desk** controlled from the bar like every other piece of hardware, with nothing of the Electron app left behind.

## Solution

Idasen Kontrol becomes an Omarchy shell plugin. A **Desk** icon sits in the bar; pressing it opens a keyboard-driven panel drawn with Omarchy's own components and theme. The panel shows the **Desk** name and its live **Height**, lets the user **Hold** or **Nudge** it up and down, stop it, disconnect it, and **Glide** to any of an unlimited list of named **Slots**. **Slots** are created by moving the **Desk** to the wanted **Height**, naming it and saving. The **Desk** **Connects** by itself, and **Slots** can be triggered from Hyprland key bindings without opening the panel.

The Electron app is deleted from the repository outright. The repository root becomes the plugin folder so the plugin installs with `omarchy plugin add`.

## User Stories

### Bar

1. As a desk owner, I want a **Desk** icon in the Omarchy bar, so that I can reach the controls without launching an app.
2. As a desk owner, I want the icon always present once the plugin is enabled, so that I can **Connect** from it when the **Desk** is disconnected.
3. As a desk owner, I want the icon dimmed while the **Desk** is disconnected, so that I can tell its state at a glance.
4. As a desk owner, I want the tooltip to show the current **Height**, so that I can check it without opening the panel.
5. As a desk owner, I want the tooltip to reflect moves made with the paddle on the **Desk**, so that it is never stale.
6. As a desk owner with several monitors, I want every bar's icon to show the same state, so that the displays never disagree.
7. As a desk owner, I want the widget to follow my theme, font and bar position, so that it looks like part of the shell.

### Pairing and connecting

8. As a new user, I want the panel to tell me to **Pair** my **Desk** when none is **Paired**, so that I know what to do first.
9. As a new user, I want a button in that empty state that opens Omarchy's Bluetooth panel, so that I can **Pair** without hunting for it.
10. As a desk owner, I want the **Desk** to **Connect** automatically when the shell starts, so that I never press Connect in daily use.
11. As a desk owner, I want the **Desk** to reconnect after a dropped connection, so that it recovers without me.
12. As a desk owner, I want a Disconnect control, so that I can release the **Desk** to the phone app.
13. As a desk owner, I want Disconnect to stick across shell restarts and reboots, so that the PC does not grab the **Desk** back.
14. As a desk owner, I want a Connect control while disconnected, so that I can resume and re-enable automatic connecting.
15. As a desk owner, I want the **Height** shown immediately on **Connect**, so that I do not have to move the **Desk** to get a reading.
16. As a desk owner, I want no desktop notification when the **Desk** disconnects, so that reconnects are not noisy.

### Reading and moving

17. As a desk owner, I want the panel to show the **Desk** name, so that I know which **Desk** I am controlling.
18. As a desk owner, I want the **Height** in whole centimetres in large digits, so that I can read it at a glance.
19. As a desk owner, I want the **Height** to update live while the **Desk** moves, so that I can stop at the right point.
20. As a desk owner, I want the **Height** to match a tape measure, so that I can trust the number.
21. As a desk owner, I want to **Hold** an up or down control and have the **Desk** stop when I release, so that movement is under my finger.
22. As a desk owner, I want a tap to **Nudge** the **Desk** a small step, so that I can fine-tune.
23. As a desk owner, I want a Stop control, so that I can halt a **Glide**.
24. As a desk owner, I want a **Hold** to end if the panel closes or loses focus, so that the **Desk** never runs away.
25. As a desk owner, I want the **Desk** to stop within about a second if the shell or the helper crashes, so that a software fault cannot keep it moving.
26. As a keyboard user, I want to **Hold** and **Nudge** with the arrow keys or `j`/`k`, so that I do not need the mouse.

### Slots

27. As a desk owner, I want an empty **Slot** list on first run with an "add your first **Slot**" hint, so that nothing is preset for me.
28. As a desk owner, I want a plus control that opens an add form, so that I can create a **Slot**.
29. As a desk owner, I want the add form to show the live **Height** in large digits, so that I can see what I am about to save.
30. As a desk owner, I want to move the **Desk** with its paddle while the add form is open, so that I can set the **Height** by hand.
31. As a desk owner, I want the panel's own up and down controls to work in the add form too, so that either way of moving is fine.
32. As a desk owner, I want to name the **Slot**, so that I can tell my **Slots** apart.
33. As a desk owner, I want Save enabled only when a valid name is typed and the **Desk** is at rest, so that I cannot save a moving or unnamed **Slot**.
34. As a desk owner, I want to cancel the add form, so that I can back out.
35. As a desk owner, I want to be told when a name is already taken, so that names stay unique.
36. As a desk owner, I want as many **Slots** as I like, so that I am not limited to four.
37. As a desk owner, I want **Slots** listed as rows with name and **Height**, lowest first, so that the list reads from sitting to standing.
38. As a desk owner, I want the list to scroll when it is long, so that the panel stays a sensible size.
39. As a desk owner, I want the **Slot** matching the current **Height** highlighted, so that I know where I am.
40. As a desk owner, I want to press a **Slot** and have the **Desk** **Glide** to exactly that **Height**, so that it arrives without creeping.
41. As a desk owner, I want a **Glide** to continue after I close the panel, so that I can get back to work.
42. As a desk owner, I want a **Glide** cancelled by Stop, by a **Hold** or **Nudge**, by another **Slot**, or by Disconnect, so that I am always in control.
43. As a desk owner, I want the **Desk**'s own collision detection to end a **Glide** cleanly, so that an obstruction does not cause retries forever.
44. As a keyboard user, I want `1`–`9` to trigger the first nine **Slots**, so that the common ones are one key away.
45. As a desk owner, I want an edit control on each row, so that I can change a **Slot**.
46. As a desk owner, I want the edit form to show both the saved **Height** and the live **Height**, so that I can compare them.
47. As a desk owner, I want renaming a **Slot** to leave its **Height** alone, so that it does not silently move.
48. As a desk owner, I want a "Use current height" control in the edit form, so that changing the **Height** is deliberate.
49. As a desk owner, I want to delete a **Slot** from its edit form, so that I can remove ones I no longer use.
50. As a desk owner, I want **Slots** to survive restarts and reboots, so that I set them up once.
51. As a desk owner, I want a **Slot** saved at the lowest **Height** to behave like any other, so that the old "reads as empty" bug is gone.

### Hotkeys

52. As a Hyprland user, I want a shell command that **Glides** to a **Slot** by name, so that I can bind "sit" and "stand" to keys.
53. As a Hyprland user, I want a shell command that stops the **Desk**, so that I can bind a stop key.
54. As a Hyprland user, I want **Slot** names matched without regard to case, so that bindings are forgiving.
55. As a Hyprland user, I want a notification when a hotkey names an unknown **Slot** or the **Desk** is not connected, so that a silent failure does not confuse me.
56. As a Hyprland user, I want shell commands to open, close and toggle the panel, so that I can bind those too.

### Installing and sharing

57. As another Omarchy user, I want to install the plugin with `omarchy plugin add`, so that there is no build step.
58. As another Omarchy user, I want a README covering pairing, requirements and hotkeys, so that I can set it up alone.
59. As another Omarchy user, I want a clear message when the Python dependency is missing, so that I know what to install.
60. As a translator, I want all text in a strings catalogue, so that a language can be added as one file.
61. As a right-to-left reader, I want the panel mirrored, so that it reads naturally.

## Implementation Decisions

### Shape

- The plugin id is `saidbenmoumen.idasen-kontrol`, a single `bar-widget` plugin whose entry point is a panel. The repository root is the plugin folder.
- Every Electron, Next.js, Tailwind and packaging file is deleted, with no legacy tag or branch. The glossary, agent docs and issue tracker stay.
- Interface is QML built from Omarchy's kit: the panel base, the keyboard panel, bar icon button, text field, action buttons, section headers, tooltip. No hand-rolled open/close animation.
- One Python helper does all GATT work. It targets the system interpreter explicitly, because a user's version manager may shadow `python3` with one that lacks the D-Bus bindings. It uses only the standard library plus the system D-Bus and GLib bindings. Bash was rejected because BlueZ drops **Height** notifications when the calling process exits; Rust was rejected because plugin installation has no build step.
- Pair and connection state come from `Quickshell.Bluetooth`, without polling. It has no GATT access and does not expose service UUIDs, which is why the helper exists.

### Modules

- **Desk protocol codec** (Python, pure). Encodes commands and targets, decodes **Height** frames and the **Desk**'s configuration replies. No I/O.
- **Desk session** (Python). Owns the movement rules: **Hold**, **Nudge**, **Glide**, stop, arrival, stall and cancellation. It talks to the **Desk** through a small link interface and to the shell through line-delimited commands in and JSON events out. This is the deep module and the main test seam.
- **BlueZ link** (Python). The only code that imports the D-Bus bindings; it implements the link interface against the real **Desk**. Imported lazily so the tests run on any interpreter.
- **Slot model** (JavaScript library, pure). Name validation, uniqueness, ordering, lookup by name, matching the current **Height**, and reading and writing the stored form.
- **Desk store** (JavaScript library, shared). One instance across every monitor's copy of the widget, with one leader that owns the helper process, as the Shure MV7+ plugin does. Holds connection state, **Height**, movement state and the **Slot** list.
- **Panel** (QML). Bar icon, tooltip, main view, add and edit form, empty states, keyboard handling and the IPC handler.

### Helper contract

- Two modes: a one-shot discovery that prints the **Paired** device advertising the Linak service, and a long-running serve mode.
- Serve mode runs whenever the **Desk** is connected and exits on disconnect. It sleeps on D-Bus signals and does not poll.
- Commands arrive one per line on standard input; events leave one JSON object per line on standard output. Closing standard input stops any movement and exits.
- Events cover: the **Desk**'s identity and base height on start, **Height** and whether it is moving, **Glide** started, arrived, cancelled or stalled, and errors.
- Commands cover: hold up, hold down, release, nudge up, nudge down, glide to a **Height**, and stop.
- A **Hold** is a heartbeat from the panel: the panel repeats the hold command while the control is pressed, and the helper stops the **Desk** if the heartbeat lapses. A hung shell therefore cannot keep the **Desk** moving.
- A **Glide** is owned by the helper and needs no heartbeat, which is what lets it survive the panel closing.
- A **Glide** ends as stalled after a bounded number of recoveries when the **Desk** reports zero speed away from the target. This is how the **Desk**'s collision detection surfaces.
- Arguments are always passed as argument lists, never interpolated into a shell command string.

### Desk protocol

These facts come from a probe against the user's **Desk** ("Desk 0936"), not from documentation, and settle a disagreement between published sources about whether the Idasen honours exact targets. It does.

| Purpose | Characteristic | Payload |
|---|---|---|
| Move | `99fa0002` | up `47 00`, down `46 00`, stop `FF 00`, wake `FE 00` |
| **Height** | `99fa0021` (read, notify) | 4 bytes little-endian: unsigned 16-bit offset above base in 0.1 mm, signed 16-bit speed |
| **Glide** target | `99fa0031` | unsigned 16-bit little-endian offset in 0.1 mm; stop is `01 80` |
| Configuration | `99fa0011` (write, notify) | query `7F <id> 00`; reply arrives as a notification |

- Service UUIDs share the suffix `-338a-1024-8a49-009c0215f78a`. The **Desk** is identified by the Linak service `99fa0001`.
- One move command travels about 8.5 mm and stops by itself in under a second. That is a **Nudge**.
- A **Hold** repeats the move command and ends with stop. The probe repeated it every 200 ms.
- A **Glide** sends wake then stop on the move characteristic, then repeats the target until arrival. A single target write travels about 8 mm and stops by itself, so the **Desk** halts within about a second if the helper dies. Arrival was exact to 0.1 mm in every trial.
- The repeat interval for a **Glide** must stay well under that self-stop window. The reference Python library uses 100 ms.
- Configuration query `81` returns the **Desk**'s base height. The reply `01 03 01 6A 18` decodes its trailing unsigned 16-bit little-endian value as 6250, meaning 625.0 mm.
- No write to the **Desk**'s stored settings is needed to unlock a **Glide** on this **Desk**. Do not write the user id.
- The **Height** is readable immediately on **Connect**. The old "nudge on connect to get a reading" hack is dropped.

### Height

- **Height** is the base height reported by the **Desk** plus the offset. If the **Desk** does not answer the base query, fall back to 620 mm, the value the reference library assumes.
- Internally **Height** is kept in millimetres at the **Desk**'s 0.1 mm resolution. It is displayed in whole centimetres only.
- A **Glide** target is clamped to the **Desk**'s travel. The upper offset limit of 6500 is carried over from the old app and the reference library and was not verified on this **Desk**.

### Slots

- A **Slot** is a name and an absolute **Height**. Any number may exist; none are preset.
- Names are required, trimmed, at most 24 characters, and unique ignoring case.
- The list is ordered by **Height**, lowest first. There is no manual reordering.
- The current **Slot** is the nearest one within 5 mm of the live **Height**.
- **Slots** are stored in the plugin's own entry in the shell's bar configuration, written through the shell's settings update call, as Elsewhen stores its cities.
- The "stay disconnected" flag is stored in the same entry.
- Adding a **Slot** saves the live **Height**. Editing keeps the saved **Height** unless "Use current height" is pressed. Deleting happens in the edit form, without a confirmation dialog.

### Panel behaviour

- Views: not **Paired**, disconnected, connected, add form, edit form.
- Connected view: **Desk** name, **Height**, up and down, Stop, Disconnect, the **Slot** rows, and the plus control.
- Up and down: a press shorter than the hold threshold is a **Nudge**; a longer press is a **Hold** that stops on release.
- Keys: arrows or `j`/`k` for up and down, `1`–`9` for the first nine **Slots**, a key for Stop. In the forms, typing goes to the name field and the arrow keys still move the **Desk**.
- Closing the panel ends a **Hold** and leaves a **Glide** running.
- The bar tooltip shows the **Desk** name and **Height** when connected, and the state otherwise.
- All displayed text is plain text. The **Desk** name and **Slot** names are untrusted input.
- Strings live in an English catalogue read through the shell's translations component. Numbers are formatted through the shell's number formatter.

### Connection

- One **Desk** is supported: the first **Paired** device found advertising the Linak service.
- With the "stay disconnected" flag clear, the plugin **Connects** at shell start and after a drop.
- Disconnect cancels any movement, disconnects, and sets the flag. Connect clears it.
- **Pairing** is never done by the plugin. The not-**Paired** view opens Omarchy's Bluetooth panel.

### Shell commands

- The plugin answers its own IPC target, named after the plugin id, rather than using the panel base's default handler.
- Methods: `open`, `close`, `toggle`, `slot <name>`, `stop`.
- `slot <name>` matches ignoring case and starts a **Glide** without opening the panel.
- A hotkey that cannot act sends a desktop notification: unknown **Slot** name, or **Desk** not connected. Nothing else in the plugin sends notifications.

## Testing Decisions

A good test here drives a module through the interface its callers use and asserts on what comes out: events, stored **Slots**, bytes sent to the **Desk**. It does not assert on internal state, timers or private helpers. No test needs a real **Desk** or a running shell.

- **Desk session, through its command and event interface, against a fake link.** This is the primary seam. The fake link records writes and plays back **Height** frames under a controllable clock. Covered behaviour:
  - a **Glide** arrives and reports arrival;
  - a **Glide** is cancelled by stop, by a **Hold** or **Nudge**, and by a second **Glide**;
  - a **Glide** reports stalled after the bounded recoveries;
  - a target outside the travel is clamped;
  - a **Hold** stops when the heartbeat lapses and on release;
  - a **Nudge** sends one move and no stop;
  - closing standard input stops movement;
  - the base height is read on start and the fallback applies when there is no reply.
- **Desk protocol codec.** Round-trips for targets and **Height** frames, the base-height reply captured from the real **Desk**, and malformed or short frames.
- **Slot model.** Name trimming, length and case-insensitive uniqueness, ordering by **Height**, lookup by name, current-**Slot** matching at and beyond the tolerance, a **Slot** at the lowest **Height**, and tolerance of missing or malformed stored data.
- **Plugin checks.** `omarchy plugin validate` on the folder, and `omarchy agent look plugin` with property overrides for each state: not **Paired**, disconnected, connected, moving, no **Slots**, many **Slots**, add form, edit form with a name clash.
- **By hand against the real Desk.** **Nudge**, **Hold** and release, **Glide** to a **Slot**, cancelling a **Glide** each way, paddle moves reflected in the panel and tooltip, Disconnect sticking across a shell restart, and hotkeys with the panel closed.

Python tests use the standard library's test runner. The JavaScript library is loaded in Node by stripping its library pragma and evaluating it in a fresh context.

Prior art is the installed Model Usage plugin: Python tests against fake backends, Node tests for its logic library loaded the same way, and a single test runner script that also calls `omarchy plugin validate`.

## Out of Scope

- Auto-move on a timer. It never worked in the old app, and moving a **Desk** unattended needs its own design.
- More than one **Desk**, or a **Desk** picker.
- **Pairing** from inside the plugin.
- The **Desk**'s three built-in memory positions. They stay untouched.
- Inches, or any unit other than centimetres.
- Manual reordering of **Slots**.
- Translations beyond English.
- A settings page or user-facing options beyond **Slots** and the disconnect state.
- Using the helper as a standalone terminal tool.
- Keeping any part of the Electron app.

## Further Notes

- **Storage risk.** It is unverified whether disabling the plugin or removing the widget from the bar deletes its configuration entry, which would delete the **Slots**. Check this first. If it does, store **Slots** in a state file under the shell's state directory instead, as the PIA plugin does for favourites.
- **Sticky disconnect risk.** It is unverified whether BlueZ reconnects a trusted **Desk** by itself. If it does, the flag alone will not keep the **Desk** disconnected, and the plugin must decide whether to disconnect again or follow reality. Verify with the real **Desk** before building the connection logic.
- **Python dependency.** The D-Bus binding is pulled in by the session manager Omarchy uses. The GLib binding is installed on the development machine but was not confirmed as part of every Omarchy install; the README must name it and the plugin must say so when it is missing.
- **Development install.** Symlink the repository into the user plugin directory. The Model Usage plugin's notes say a symlinked install needs a shell restart to pick up QML and JavaScript edits, so live reload may not apply.
- **Licence.** None has been chosen. One is needed before the plugin is advertised for others to install.
- **Speed units.** The speed field was only used as zero versus non-zero. Its unit is unverified.
- **Probe scope.** Every protocol fact above was observed on one **Desk**. Other Idasen or Linak controllers may differ, notably in base height and in whether a **Glide** needs the user id written first.

## Comments

### 2026-12-17 — risks checked before building

- **Storage risk: confirmed.** The plugin's `shell.json` entry is deleted by `omarchy plugin disable`, `omarchy plugin remove`, taking the widget off the bar, `omarchy bar defaults` and `omarchy refresh shell`. The fallback applies: **Slots** and the "stay disconnected" flag are stored in a state file under the shell's state directory, in a folder named after the plugin id. This replaces "stored in the plugin's own entry in the shell's bar configuration" under Slots.
- **Sticky disconnect risk: cleared.** BlueZ did not reconnect the trusted **Desk** in 150 s after a disconnect, and nothing in Omarchy does either. The flag alone keeps the **Desk** disconnected. Connecting at shell start and after a drop is entirely the plugin's job and needs a retry. If the **Desk** is connected from elsewhere while the flag is set, the plugin shows it connected and leaves the flag set.
- **Plugin checks.** `omarchy agent look plugin` renders only the bar icon, never the panel. Panel states are rendered offscreen from view components instead (`tests/look`).
- **Hotkeys** only work while the widget is on the bar, because a plugin that is off the bar is not loaded.

### 2026-12-17 — implemented on `omarchy-plugin`

- All ten tickets under `issues/` are resolved and merged into the `omarchy-plugin` branch; code review fixes are merged in `4a2a2fe`.
- Not yet done: the by-hand checklist against the real **Desk** and the running shell (in `README.md`), merging to `main`, and choosing a licence.
- Agents never sent a movement command to the real **Desk**; **Nudge**, **Hold** and **Glide** are unverified on hardware with this code.
