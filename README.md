# Idasen Kontrol

An Omarchy shell plugin that controls an IKEA Idasen standing desk from the bar. A Desk icon opens a keyboard-driven panel with the Desk's Height in centimetres. From it you move the Desk up and down, send it to Slots, the named Heights you have saved, and let Auto move switch it between Slots on a timer. Slots can also be bound to keys in Hyprland.

The plugin reaches the Desk over Bluetooth through a small Python helper that ships with it. Nothing is built or downloaded when it is installed.

Everything the plugin knows about the Desk's protocol was observed on one Desk, an IKEA Idasen with Linak electronics that calls itself "Desk 0936". Other Idasen or Linak desks may differ.

## Requirements

- Omarchy with the Quickshell shell and schema 1 plugins. Built and checked on Omarchy 4.6.1.
- An IKEA Idasen desk within Bluetooth range.
- The system Python, `/usr/bin/python3`, with two Arch packages: `python-dbus` and `python-gobject`. Omarchy's session manager pulls in the first. The second may be missing:

  ```bash
  omarchy pkg add python-dbus python-gobject
  ```

  To check them:

  ```bash
  /usr/bin/python3 -c 'import dbus.mainloop.glib; from gi.repository import GLib'
  ```

  The helper always runs under `/usr/bin/python3`, so a `python3` from mise or pyenv does not matter. When a package is missing, the panel names it and shows the command that installs it. The plugin does not check again until the shell restarts, so install the package and then run:

  ```bash
  omarchy restart shell
  ```

## Install

```bash
omarchy plugin add https://github.com/saidbenmoumen/idasen-kontrol --enable
```

Run it from a terminal: it asks you to confirm, because a plugin runs inside the shell, and then which bar section to put the icon in (`right` by default).

```bash
omarchy bar move saidbenmoumen.idasen-kontrol --section right   # move the icon
omarchy plugin remove saidbenmoumen.idasen-kontrol
```

To update, restart the shell afterwards: until then it keeps running the code it first read.

```bash
omarchy plugin update saidbenmoumen.idasen-kontrol
omarchy restart shell
```

## Pair the Desk

Pairing is the one-time bonding between the computer and the Desk. The plugin never Pairs; Omarchy's Bluetooth panel does.

1. Click the Desk icon. With no Desk Paired the panel says so and offers **Open Bluetooth**.
2. Put the Desk in pairing mode with the Bluetooth button on its paddle (see IKEA's manual), and Pair it in the Bluetooth panel.
3. Open the Desk panel again. The plugin Connects by itself and shows the Height.

One Desk is supported: the first Paired one that advertises the Linak service.

## Use

The bar icon is dimmed while the Desk is not connected. Its tooltip shows the Desk's name and Height when connected, and the state otherwise.

The panel's header shows the Desk's Height, its name and its state. At its end are the switch that connects and disconnects the Desk, and the cog that opens the settings.

Under the header:

- **Stop** stops the Desk. It is greyed out while the Desk is at rest.
- **Auto** turns Auto move on and off; see [Auto move](#auto-move). Until it is set up, it opens the settings instead.
- **Up** and **down**: a tap is a Nudge, one small step (about 8 mm on the Desk this was built with). Keeping the control pressed for longer than a quarter of a second is a Hold: the Desk moves until you let go.
- The Slots, two to a row: pressing one starts a Glide, and the Desk moves on its own to that Height.

| Key | Does |
|---|---|
| `↑` or `K`, `↓` or `J` | Nudge on a tap, Hold while kept down |
| `Space` | Stop |
| `1`–`9` | Glide to one of the first nine Slots, lowest first |
| `Enter` or `Space` | While not connected: the panel's one action, Open Bluetooth or Connect |
| `Tab`, `Shift+Tab` | The next or previous panel on the bar |
| `Esc` | Leave the settings, or close the panel |

A Hold lasts only while its key or button is down, and ends when the panel closes or loses the keyboard. A Glide carries on after the panel is closed. Stop, a Nudge, a Hold, another Slot or Disconnect ends it.

A Glide that something is in the way of ends by itself: about four seconds after the Desk has come to rest short of the Slot, and in any case about five seconds after it last got closer to it.

A Glide does not outlive the shell. When the shell quits or restarts, the plugin is reloaded, or the monitor whose bar was running the helper goes away, the Desk stops by itself within about a second and the Glide is not taken up again.

### Connection

The switch in the header says whether the plugin keeps the Desk connected.

- While it is on, the plugin Connects when the shell starts, and again after the connection drops: it retries after 5 seconds, then 15, then every minute.
- Turning it off stops the Desk and releases it, for the phone app for instance. It stays off, across shell restarts and reboots, until you turn it on.
- A disconnect made in Omarchy's Bluetooth panel does not stick: the plugin Connects again. Use the switch.
- If something else connects the Desk to the computer while the switch is off, the panel shows it connected and controls it as usual, but still does not Connect by itself later.
- "Not responding" under the Desk's name means the Desk is connected but the helper could not read it. The plugin keeps trying.

## Slots

A Slot is a name and a Height. There can be any number of them, and the list starts empty. Slots are added and edited in the settings, which the cog in the header opens in place of the Desk and its controls. The arrow beside the Settings title, or `Esc`, goes back.

- **Add**: move the Desk to the Height you want, open the settings, press **+**, type a name, press `Enter`. The Slot is saved at the Height the Desk is at, so the Desk has to be at rest. The form shows that Height and the controls that move the Desk, and the arrow keys move it too.
- **Edit**: press the Slot's row. Renaming keeps the saved Height. **Use current height** changes the Slot to the Desk's current Height when you save. **Delete** removes it at once, without asking.
- Names are at most 24 characters and unique, ignoring case.
- The Slots are ordered by Height, lowest first. The Slot within 5 mm of the Desk's Height is highlighted.

The forms are opened with the pointer. In a form `Enter` saves, `Esc` cancels and the arrow keys still move the Desk; `J`, `K`, `Space` and the digits type into the name.

## Auto move

Auto move switches the Desk between Slots on a timer: sitting for 30 minutes, then standing for 20, and round again, for instance.

1. Open the settings with the cog. Under **Auto move**, check the Slots to go between, at least two, and set how long the Desk stays at each with **−** and **+**, from 5 minutes to 4 hours in steps of 5. Changes are saved as you make them.
2. Back on the first page, press **Auto**. Until two Slots are checked, it opens the settings, which say in red what is missing.

When Auto move starts at a checked Slot, the Desk stays there for that Slot's time first. Anywhere else, it glides to the nearest checked Slot first. After that it glides to the next checked Slot up each time the one before is over, and from the highest back to the lowest. The next Slot and the time left show beside the Slots heading.

- Auto move carries on with the panel closed.
- Stop, a Nudge or a Hold stops the Desk without turning Auto move off. It moves on when the current time is over.
- A Glide to a checked Slot, from the panel or a key binding, starts that Slot's time over.
- Changing the time of the Slot it is at changes the time left. Unchecking a Slot so that fewer than two are left turns it off.
- It is turned off when the switch is turned off and when the Desk disconnects, and is not taken up again when the Desk comes back. It does not survive a shell restart.
- When the computer has slept through a switch, the Desk moves within a minute of it waking, if it is still connected.

Slots, Auto move's settings and the switch's position are stored in `${XDG_STATE_HOME:-~/.local/state}/omarchy/saidbenmoumen.idasen-kontrol/state.json`, outside the plugin and the shell's configuration. They survive disabling, updating and removing the plugin. Delete the file after removing the plugin if you want them gone.

A `state.json` that is not valid JSON, after an edit by hand for instance, reads as no Slots. Before the plugin first saves over it, it keeps what the file held beside it as `state.json.corrupt`, replacing any earlier one.

## Key bindings

The plugin answers five shell commands:

```bash
omarchy-shell saidbenmoumen.idasen-kontrol open
omarchy-shell saidbenmoumen.idasen-kontrol close
omarchy-shell saidbenmoumen.idasen-kontrol toggle
omarchy-shell saidbenmoumen.idasen-kontrol stop
omarchy-shell saidbenmoumen.idasen-kontrol slot sit
omarchy-shell saidbenmoumen.idasen-kontrol slot 'Standing desk'
```

- `open` and `toggle` open the panel on the focused monitor.
- `slot <name>` starts a Glide without opening the panel. The name is one argument, matched ignoring case and surrounding spaces, so a name with a space needs quotes.
- `slot` and `stop` send a notification when they cannot act: "No slot named “…”" or "Desk not connected". Nothing else in the plugin sends notifications.
- They only work while the icon is on the bar. A plugin that is off the bar is not loaded.

To bind them, add lines like these to `~/.config/hypr/bindings.lua`:

```lua
o.bind("SUPER + CTRL + ALT + K", "Desk", { ipc = "saidbenmoumen.idasen-kontrol.toggle" })
o.bind("SUPER + CTRL + ALT + X", "Desk: stop", { ipc = "saidbenmoumen.idasen-kontrol.stop" })
o.bind("SUPER + CTRL + ALT + DOWN", "Desk: sit", "omarchy-shell saidbenmoumen.idasen-kontrol slot sit")
o.bind("SUPER + CTRL + ALT + UP", "Desk: stand", "omarchy-shell saidbenmoumen.idasen-kontrol slot 'Standing desk'")
```

The `{ ipc = … }` form takes no arguments, so `slot` is written as a command. These keys are free in Omarchy 4.6.1's defaults; `omarchy menu keybindings --print` lists what is taken on your machine.

## Limits

- One Desk, centimetres only, English only. Other languages are one file each in `i18n/`.
- The Height is the base height the Desk reports plus how far it is raised. A Desk that does not report one is taken to stand 62 cm high at its lowest.
- A Glide target is kept within 65 cm above the base. That upper limit comes from other Idasen software and was not measured.
- The Heights stored in the Desk itself are neither read nor changed.

## Development

Install the checkout as the plugin with a symlink:

```bash
git clone https://github.com/saidbenmoumen/idasen-kontrol
cd idasen-kontrol
omarchy plugin validate .
mkdir -p ~/.config/omarchy/plugins
ln -sfn "$PWD" ~/.config/omarchy/plugins/saidbenmoumen.idasen-kontrol
omarchy-shell shell rescanPlugins
omarchy plugin enable saidbenmoumen.idasen-kontrol --section right
```

The shell does not watch through a symlink, and a reload keeps running the QML it first read. After an edit:

```bash
omarchy restart shell
```

Validate the checkout, not the symlink: `omarchy plugin validate` refuses a path that is one.

### Tests

```bash
tests/run
```

runs the Python tests of the helper under `/usr/bin/python3`, the Node tests of the Slot model, of Auto move, as a model and as the store runs it on a clock the tests turn, and of the text the store cleans, and `omarchy plugin validate`. They need neither a Desk nor the two Python packages.

```bash
tests/look --list
tests/look --out /tmp/idasen-look
tests/look --out /tmp/idasen-look missing-binding edit-form-clash
```

render the panel's states offscreen, one image each, from `tests/look-states.json`. Nothing appears on screen and no Desk, helper or state file is touched. A time in a state is written `"now+<milliseconds>"`.

```bash
omarchy agent look plugin . --set deskPaired=true
omarchy agent look plugin . --set deskPaired=true deskConnected=true 'deskName=Desk 0936' heightMm=1123.4
```

render the bar icon in a state. This one opens a small window for a moment.

### Where things are

- `Panel.qml`: the bar icon, the panel and the shell commands.
- `DeskView.qml` and the views beside it: what the panel shows. They take plain properties, which is what `tests/look` renders. `SettingsView.qml` is the settings page.
- `DeskStore.js`, `DeskStoreMember.qml`: one state for every monitor's copy of the icon, the connection rules, Auto move's timer, the state file and the helper process.
- `SlotModel.js`: Slot names, order and storage.
- `AutoMove.js`: Auto move's settings, and which Slot comes next.
- `helper/`: the Python helper. `desk_session.py` holds the rules of Hold, Nudge and Glide, `desk_codec.py` the bytes, `bluez_link.py` BlueZ.
- `i18n/en.json`: every string.
- `GLOSSARY.md`: the words used here and in the code.

## By hand

None of the tests moves a Desk. Before a release, check these against a real one.

Moving:

- [ ] A tap on up or down, with the button, an arrow key and `K`/`J`, is one Nudge: a small step that ends by itself.
- [ ] Keeping it pressed is a Hold: the Desk moves until release, then stops.
- [ ] One long key press is one Hold, not several Nudges.
- [ ] A Hold ends when the keyboard leaves the panel: switch workspace during one, and lock the screen during one.
- [ ] Stop and `Space` stop the Desk.
- [ ] Moves made with the Desk's paddle show in the panel and in the tooltip.
- [ ] The Height matches a tape measure.

Glides:

- [ ] A Slot row and its digit key Glide to that Height, and the Slot is highlighted on arrival.
- [ ] A Glide carries on with the panel closed.
- [ ] A Glide is cancelled by Stop, by a Nudge, by a Hold and by Disconnect, and another Slot takes it over.
- [ ] A Glide blocked by an obstacle ends as stalled: within about five seconds of the Desk last getting closer to the Slot it is at rest, and the panel no longer says it is gliding or moving.
- [ ] Restarting the shell during a Hold and during a Glide stops the Desk within about a second, and the Glide is not taken up again.

Auto move:

- [ ] **Auto** with fewer than two Slots checked opens the settings, with the red note under Auto move.
- [ ] Started at a checked Slot, the Desk stays; started elsewhere, it glides to the nearest checked Slot.
- [ ] With 5-minute times, the Desk goes to the next Slot when the time is over, with the panel closed, and round again.
- [ ] The time left beside the Slots heading counts down, and follows a change to the current Slot's time.
- [ ] Turning the switch off, and cutting the Desk's power, turns Auto move off.

Slots:

- [ ] The cog opens the settings; their back arrow and `Esc` go back, out of a form first; closing the panel leaves the settings.
- [ ] When a form opens, typing lands in the name field, the arrow keys still move the Desk, and `J`, `K`, `Space` and digits type.
- [ ] Save is off for a taken or empty name, and while the Desk moves when the Slot is to take the current Height.
- [ ] A long Slot list scrolls.
- [ ] Slots survive a shell restart.
- [ ] On a second monitor, the panel follows an edit made on the first.

Connection:

- [ ] "Open Bluetooth" opens the Bluetooth panel.
- [ ] On Connect the Height shows without moving the Desk.
- [ ] The switch turned off sticks across a shell restart, and turning it on brings the Desk back.
- [ ] The Desk reconnects by itself after a drop, such as its power being cut and restored.
- [ ] No notification appears when the Desk disconnects.

Shell commands, with the panel closed:

- [ ] `open`, `close`, `toggle`, `stop` and `slot <name>`, including a quoted two-word name.
- [ ] `open` and `toggle` land on the focused monitor.
- [ ] `slot` with an unknown name notifies "No slot named “…”"; `slot` and `stop` while disconnected notify "Desk not connected".

Looks:

- [ ] On the real bar the icon is dimmed while not connected and lit while connected, and the tooltip shows the name and Height.
- [ ] The panel reads well in a dark theme.

## Licence

No licence has been chosen yet, so the repository has no licence file and the manifest no `license` field.
