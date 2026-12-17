"""The Desk as BlueZ presents it on the system bus.

The only module that needs the D-Bus and GLib bindings, so it is imported
only once they are known to be there.

    Bluez().paired_desk()         the first Paired Desk, or None
    Bluez().paired_desk(address)  the Paired Desk with that address, or None
    desk.address, desk.name, desk.connected
                                  as BlueZ knew them when the Desk was found
    desk.watch(loop, on_ready, on_lost)
                                  hand over a link once the Desk can be used,
                                  and say when it is gone
    Loop(on_link_error)           the main loop; also a DeskSession's timers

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


class BluetoothUnavailable(Exception):
    """BlueZ cannot be reached, or the machine has no Bluetooth adapter."""


class LinkError(Exception):
    """A call to the Desk failed."""


def _desk_call(method, *arguments):
    try:
        return method(*arguments)
    except dbus.DBusException as error:
        raise LinkError(str(error)) from error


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
        """Call on_ready(link) once the Desk's services can be used, and
        on_lost() once it is no longer connected, which may come first.
        Either may be called before this returns."""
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
        loop.guard(self._on_first_look)()

    def reachable(self):
        """Whether BlueZ still holds the Desk's services open, asked afresh."""
        try:
            return bool(self._properties.Get(_DEVICE, "ServicesResolved"))
        except dbus.DBusException:
            return False

    def _on_first_look(self):
        self._on_properties(_DEVICE, _desk_call(self._properties.GetAll, _DEVICE), [])

    def _on_properties(self, interface, changed, invalidated):
        if interface != _DEVICE or self._lost:
            return
        connected = changed.get("Connected")
        resolved = changed.get("ServicesResolved")
        # On a disconnect the services go first, the connection after.
        if (connected is not None and not connected) or (
            self._link is not None and resolved is not None and not resolved
        ):
            self._lost = True
            self._on_lost()
        elif resolved and self._link is None:
            self._link = self._open_link()
            self._on_ready(self._link)

    def _open_link(self):
        characteristics = {}
        for path, interfaces in _desk_call(_managed_objects, self._bus).items():
            characteristic = interfaces.get(_CHARACTERISTIC)
            if characteristic is not None and path.startswith(self._path + "/"):
                characteristics[str(characteristic["UUID"]).lower()] = dbus.Interface(
                    self._bus.get_object(_BLUEZ, path), _CHARACTERISTIC
                )
        return BluezLink(self._bus, self._loop, self.name, self.address, characteristics)


class BluezLink:
    """The link a DeskSession reaches the Desk through."""

    def __init__(self, bus, loop, name, address, characteristics):
        self.name = name
        self.address = address
        self._bus = bus
        self._loop = loop
        self._characteristics = characteristics
        self._read_echoes = {}
        self._abandoned = False

    def write(self, uuid, data):
        if self._abandoned:
            return
        # Acknowledged by the Desk before the call returns, so the stops
        # written at the end of input have arrived when the helper exits.
        _desk_call(
            self._characteristic(uuid).WriteValue,
            dbus.Array([dbus.Byte(byte) for byte in data], signature="y"),
            {"type": "request"},
        )

    def read(self, uuid):
        value = bytes(_desk_call(self._characteristic(uuid).ReadValue, {}))
        self._read_echoes[uuid] = value
        return value

    def subscribe(self, uuid, callback):
        characteristic = self._characteristic(uuid)

        def on_properties(interface, changed, invalidated):
            if "Value" not in changed:
                return
            value = bytes(changed["Value"])
            # BlueZ announces the result of a read the same way as a
            # notification; that one is not news.
            if self._read_echoes.get(uuid) == value:
                del self._read_echoes[uuid]
                return
            callback(value)

        self._bus.add_signal_receiver(
            self._loop.guard(on_properties),
            dbus_interface=_PROPERTIES,
            signal_name="PropertiesChanged",
            bus_name=_BLUEZ,
            path=characteristic.object_path,
        )
        _desk_call(characteristic.StartNotify)

    def abandon(self):
        """The Desk is out of reach: drop every write from now on."""
        self._abandoned = True

    def _characteristic(self, uuid):
        try:
            return self._characteristics[uuid]
        except KeyError:
            raise LinkError(f"the Desk has no characteristic {uuid}") from None


class _Timer:
    def __init__(self, ms, callback, repeating):
        self._callback = callback
        self._repeating = repeating
        self._cancelled = False
        self._source = GLib.timeout_add(ms, self._on_due)

    def _on_due(self):
        self._callback()
        # A callback may cancel its own timer, which removes the source.
        return self._repeating and not self._cancelled

    def cancel(self):
        self._cancelled = True
        GLib.source_remove(self._source)


class Loop:
    """A GLib main loop that runs callbacks until one of them stops it.

    Every callback it runs is guarded: a LinkError goes to on_link_error,
    any other exception stops the loop and is raised again by run(), and
    nothing runs once the loop has been stopped.
    """

    def __init__(self, on_link_error):
        self._loop = GLib.MainLoop()
        self._on_link_error = on_link_error
        self._stopped = False
        self._failure = None

    def guard(self, callback):
        def guarded(*arguments):
            if self._stopped:
                return
            try:
                try:
                    callback(*arguments)
                except LinkError as error:
                    self._on_link_error(error)
            except Exception as error:
                self._failure = error
                self.stop()

        return guarded

    def after(self, ms, callback):
        return _Timer(ms, self.guard(callback), repeating=False)

    def every(self, ms, callback):
        return _Timer(ms, self.guard(callback), repeating=True)

    def cancel(self, timer):
        timer.cancel()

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

        GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGTERM, on_signal)

    def run(self):
        if not self._stopped:
            self._loop.run()
        if self._failure is not None:
            raise self._failure

    def stop(self):
        self._stopped = True
        self._loop.quit()
