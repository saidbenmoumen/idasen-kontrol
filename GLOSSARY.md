# Idasen Kontrol

Controlling an IKEA Idasen standing desk from the Omarchy bar.

## Language

**Desk**:
The IKEA Idasen standing desk being controlled, reached over Bluetooth.
_Avoid_: Device, controller

**Pair**:
The one-time bonding between the computer and a **Desk**, done before it can ever be used.
_Avoid_: Connect, link

**Connect**:
Opening a live session with an already **Paired** **Desk**, during which it can be read and moved.
_Avoid_: Pair

**Height**:
The distance from the floor to the top of the **Desk**, in centimetres.
_Avoid_: Position, level

**Slot**:
A named **Height** the user has saved, which the **Desk** can be sent back to. There can be any number of them.
_Avoid_: Preset, memory, memory cell, favourite

**Hold**:
Moving the **Desk** up or down for as long as a control is kept pressed, stopping on release.
_Avoid_: Long move

**Nudge**:
A single short step up or down, produced by a tap instead of a **Hold**.
_Avoid_: Short move

**Glide**:
Moving the **Desk** on its own to a chosen **Height**, such as a **Slot**, until it arrives or is stopped.
_Avoid_: Move to

**Auto move**:
Taking the **Desk** through the **Slots** chosen for it in turn, lowest first and round again, with a **Glide** to each when the **Stay** at the one before is over. It is on until turned off, or until the **Desk** is disconnected.
_Avoid_: Glide, schedule, routine, cycle

**Stay**:
How long **Auto move** keeps the **Desk** at a **Slot** before it goes on to the next, in whole minutes. Each **Slot** has its own.
_Avoid_: Timer, duration, interval
