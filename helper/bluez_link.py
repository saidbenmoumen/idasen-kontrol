"""The Desk as BlueZ presents it on the system bus.

The only module that needs the D-Bus and GLib bindings, so it is imported
only once they are known to be there.

    Bluez().paired_desk()         the first Paired Desk, or None
    Bluez().paired_desk(address)  the Paired Desk with that address, or None
    desk.address, desk.name, desk.connected
                                  as BlueZ knew them when the Desk was found
    desk.watch(loop, on_ready, on_lost)
                                  hand over a link once the Desk can be used,
                                  and say when it no longer can
    Loop()                        the main loop; also a DeskSession's timers

Nothing here polls: the loop sleeps until BlueZ signals, a timer is due, or
input arrives.
"""

import os
import signal

import dbus
import dbus.mainloop.glib
from gi.repository import GLib

from helper import desk_codec

_BLUEZ = "org.bluez"
_OBJECT_MANAGER = "org.freedesktop.DBus.ObjectManager"
_PROPERTIES = "org.freedesktop.DBus.Properties"
_ADAPTER = "org.bluez.Adapter1"
_DEVICE = "org.bluez.Device1"
_CHARACTERISTIC = "org.bluez.GattCharacteristic1"

# The Desk answers within two connection intervals, about 0.1 s. Every call
# to it blocks the loop, so one it never answers must not block for long.
_DESK_CALL_TIMEOUT_S = 5

# Below BlueZ's signals and input. A timer whose callback outlasts its
# interval is due again at once, and would otherwise let through only one
# signal for each time it runs.
_TIMER_PRIORITY = GLib.PRIORITY_DEFAULT_IDLE


class BluetoothUnavailable(Exception):
    """BlueZ cannot be reached, or the machine has no Bluetooth adapter."""


class Bluez:
    def __init__(self):
        dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
        try:
            self._bus = dbus.SystemBus()
        except dbus.DBusException as error:
            raise BluetoothUnavailable(str(error)) from error

    def paired_desk(self, address=None):
        try:
            objects = _managed_objects(self._bus)
        except dbus.DBusException as error:
            raise BluetoothUnavailable(str(error)) from error
        if not any(_ADAPTER in interfaces for interfaces in objects.values()):
            raise BluetoothUnavailable("no Bluetooth adapter")
        # BlueZ keeps a Paired device's services while it is disconnected.
        for path in sorted(objects):
            device = objects[path].get(_DEVICE)
            if device is None or not device.get("Paired"):
                continue
            services = [str(uuid).lower() for uuid in device.get("UUIDs", [])]
            if desk_codec.LINAK_SERVICE not in services:
                continue
            if address is None or str(device.get("Address", "")).upper() == address.upper():
                return Desk(self._bus, path, device)
        return None


def _managed_objects(bus):
    manager = dbus.Interface(bus.get_object(_BLUEZ, "/"), _OBJECT_MANAGER)
    return manager.GetManagedObjects()


class Desk:
    def __init__(self, bus, path, device):
        self._bus = bus
        self._path = str(path)
        self._properties = dbus.Interface(bus.get_object(_BLUEZ, path), _PROPERTIES)
        self.address = str(device.get("Address", ""))
        self.name = str(device.get("Alias", ""))
        self.connected = bool(device.get("Connected"))
        self._loop = None
        self._on_ready = None
        self._on_lost = None
        self._link = None
        self._lost = False

    def watch(self, loop, on_ready, on_lost):
        """Call on_ready(link) once the Desk's services can be used, which
        may be before this returns.

        Call on_lost(fault) once the Desk can no longer be used, which may
        come first: fault is None when the Desk is not connected, and
        otherwise describes a call it did not take while connected. It is
        called from the loop, never from inside a call on the link. By then
        the link drops every write and reads nothing.
        """
        self._loop = loop
        self._on_ready = on_ready
        self._on_lost = on_lost
        self._bus.add_signal_receiver(
            loop.guard(self._on_properties),
            dbus_interface=_PROPERTIES,
            signal_name="PropertiesChanged",
            bus_name=_BLUEZ,
            path=self._path,
        )
        self._bus.watch_name_owner(_BLUEZ, loop.guard(self._on_bluez_owner))
        try:
            now = self._properties.GetAll(_DEVICE)
        except dbus.DBusException as error:
            self._lose(str(error))
            return
        self._on_properties(_DEVICE, now, [])

    def _on_bluez_owner(self, owner):
        # BlueZ takes its connections with it and signals nothing.
        if not owner:
            self._lose(None)

    def _on_properties(self, interface, changed, invalidated):
        if interface != _DEVICE or self._lost:
            return
        connected = changed.get("Connected")
        resolved = changed.get("ServicesResolved")
        # On a disconnect the services go first, the connection after.
        if (connected is not None and not connected) or (
            self._link is not None and resolved is not None and not resolved
        ):
            self._lose(None)
        elif resolved and self._link is None:
            self._link = self._open_link()
            self._on_ready(self._link)

    def _open_link(self):
        characteristics = {}
        try:
            objects = _managed_objects(self._bus)
        except dbus.DBusException:
            # The link's first call reports it.
            objects = {}
        for path, interfaces in objects.items():
            characteristic = interfaces.get(_CHARACTERISTIC)
            if characteristic is not None and path.startswith(self._path + "/"):
                characteristics[str(characteristic["UUID"]).lower()] = dbus.Interface(
                    self._bus.get_object(_BLUEZ, path), _CHARACTERISTIC
                )
        return BluezLink(self, self._bus, self._loop, characteristics, self._on_failed_call)

    def _on_failed_call(self, fault):
        # A call that fails as the Desk drops is a disconnect, not a fault.
        try:
            resolved = bool(self._properties.Get(_DEVICE, "ServicesResolved"))
        except dbus.DBusException:
            resolved = False
        self._lose(fault if resolved else None)

    def _lose(self, fault):
        if self._lost:
            return
        self._lost = True
        if self._link is not None:
            self._link.shut()
        self._loop.soon(self._on_lost, fault)


class BluezLink:
    """The link a DeskSession reaches the Desk through.

    A call the Desk does not take never raises into the session, which could
    not recover from it: the link shuts instead, and the Desk's watcher is
    told.
    """

    def __init__(self, desk, bus, loop, characteristics, on_failed_call):
        self.name = desk.name
        self.address = desk.address
        self._bus = bus
        self._loop = loop
        self._characteristics = characteristics
        self._on_failed_call = on_failed_call
        self._read_echoes = {}
        self._is_shut = False

    def write(self, uuid, data):
        # Acknowledged by the Desk before the call returns, so the stops
        # written at the end of input have arrived when the helper exits.
        self._call(
            uuid,
            "WriteValue",
            dbus.Array([dbus.Byte(byte) for byte in data], signature="y"),
            {"type": "request"},
        )

    def read(self, uuid):
        value = self._call(uuid, "ReadValue", {})
        if value is None:
            return b""
        value = bytes(value)
        self._read_echoes[uuid] = value
        return value

    def subscribe(self, uuid, callback):
        def on_properties(interface, changed, invalidated):
            if "Value" not in changed or self._is_shut:
                return
            value = bytes(changed["Value"])
            # BlueZ announces the result of a read the same way as a
            # notification, and the session has that result already.
            if self._read_echoes.pop(uuid, None) != value:
                callback(value)

        characteristic = self._characteristics.get(uuid)
        if characteristic is not None:
            self._bus.add_signal_receiver(
                self._loop.guard(on_properties),
                dbus_interface=_PROPERTIES,
                signal_name="PropertiesChanged",
                bus_name=_BLUEZ,
                path=characteristic.object_path,
            )
        self._call(uuid, "StartNotify")

    def shut(self):
        self._is_shut = True

    def _call(self, uuid, method, *arguments):
        if self._is_shut:
            return None
        characteristic = self._characteristics.get(uuid)
        if characteristic is None:
            self._on_failed_call(f"the Desk has no characteristic {uuid}")
            return None
        try:
            return getattr(characteristic, method)(*arguments, timeout=_DESK_CALL_TIMEOUT_S)
        except dbus.DBusException as error:
            self._on_failed_call(f"{method} on {uuid}: {error}")
            return None


class Loop:
    """A GLib main loop that runs callbacks until one of them stops it.

    Every callback it runs is guarded: an exception stops the loop and is
    raised again by run(), and nothing runs once the loop has been stopped.
    """

    def __init__(self):
        self._loop = GLib.MainLoop()
        self._stopped = False
        self._failure = None

    def guard(self, callback):
        def guarded(*arguments):
            if self._stopped:
                return
            try:
                callback(*arguments)
            except Exception as error:
                self._failure = error
                self.stop()

        return guarded

    def soon(self, callback, *arguments):
        """Call before anything else the loop has to do."""
        GLib.idle_add(self.guard(callback), *arguments, priority=GLib.PRIORITY_HIGH)

    def after(self, ms, callback):
        callback = self.guard(callback)

        def on_due():
            callback()
            return GLib.SOURCE_REMOVE

        return GLib.timeout_add(ms, on_due, priority=_TIMER_PRIORITY)

    def every(self, ms, callback):
        callback = self.guard(callback)

        def on_due():
            callback()
            # GLib ignores this when the callback cancelled its own timer.
            return GLib.SOURCE_CONTINUE

        return GLib.timeout_add(ms, on_due, priority=_TIMER_PRIORITY)

    def cancel(self, timer):
        GLib.source_remove(timer)

    def now(self):
        return GLib.get_monotonic_time() // 1000

    def read_lines(self, descriptor, on_line, on_end):
        """Call on_line(text) for each complete line read from the
        descriptor, then on_end() once at its end."""
        on_line = self.guard(on_line)
        on_end = self.guard(on_end)
        pending = bytearray()

        def on_readable(source, condition):
            try:
                chunk = os.read(descriptor, 4096)
            except OSError:
                chunk = b""
            if not chunk:
                # A last line without its newline may be cut short, and half
                # a Height is another Height: it is dropped.
                on_end()
                return GLib.SOURCE_REMOVE
            pending.extend(chunk)
            *lines, rest = bytes(pending).split(b"\n")
            pending[:] = rest
            for line in lines:
                on_line(line.decode("utf-8", "replace"))
            return GLib.SOURCE_CONTINUE

        GLib.io_add_watch(
            descriptor,
            GLib.PRIORITY_DEFAULT,
            GLib.IO_IN | GLib.IO_HUP | GLib.IO_ERR,
            on_readable,
        )

    def on_terminate(self, callback):
        callback = self.guard(callback)

        def on_signal():
            callback()
            return GLib.SOURCE_CONTINUE

        for number in (signal.SIGINT, signal.SIGTERM):
            GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, number, on_signal)

    def run(self):
        if not self._stopped:
            self._loop.run()
        if self._failure is not None:
            raise self._failure

    def stop(self):
        self._stopped = True
        self._loop.quit()
