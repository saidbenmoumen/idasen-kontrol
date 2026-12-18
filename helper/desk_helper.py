#!/usr/bin/python3
"""Talks to the Desk for the shell.

    desk_helper.py discover
        Print the first Paired Desk and exit:
            {"event": "discovery", "desk": {"address": "DE:AC:1F:C5:EE:08", "name": "Desk 0936", "connected": true}}
            {"event": "discovery", "desk": null}

    desk_helper.py serve <address>
        Run a DeskSession for that Desk: its commands on standard input,
        its events on standard output (see desk_session). Ends when
        standard input closes or on SIGTERM, stopping any movement first,
        and when the Desk is not or no longer connected, with a last line:
            {"event": "disconnected"}
        A command that arrives before the Desk can be used is refused as
        "not-ready", as the session refuses an early glide.

Standard output carries one JSON object per line and nothing else. An error
that ends the run is its last line:

    {"event": "error", "reason": "usage"}
    {"event": "error", "reason": "missing-binding", "packages": ["python-gobject"]}
    {"event": "error", "reason": "bluetooth-unavailable"}
    {"event": "error", "reason": "not-paired", "address": "DE:AC:1F:C5:EE:08"}
    {"event": "error", "reason": "link-failed"}
    {"event": "error", "reason": "internal"}

Before "internal" ends a serve run, any movement is stopped.

Exit status: 0 for a discovery result and for a serve run that ended as
described above, 1 for an error, 2 for "usage", 3 for "missing-binding".
"""

import importlib
import json
import os
import sys
import traceback

# Run as a script, only this file's own directory is importable.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from helper.desk_session import DeskSession

USAGE = """\
usage: desk_helper.py discover
       desk_helper.py serve <address>
"""

EXIT_OK = 0
EXIT_ERROR = 1
EXIT_USAGE = 2
EXIT_MISSING_BINDING = 3

# What the BlueZ link imports, and the Arch package each comes from.
BINDINGS = (("dbus.mainloop.glib", "python-dbus"), ("gi.repository.GLib", "python-gobject"))


def emit(event):
    try:
        sys.stdout.write(json.dumps(event) + "\n")
        sys.stdout.flush()
    except BrokenPipeError:
        # The shell is gone and the end of input follows. Until then events
        # go nowhere, and so does the interpreter's last flush.
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())


def missing_packages():
    missing = []
    for module, package in BINDINGS:
        try:
            importlib.import_module(module)
        except ImportError as error:
            print(f"cannot import {module}: {error}", file=sys.stderr)
            missing.append(package)
    return missing


class Serve:
    def __init__(self, bluez_link, desk):
        self._desk = desk
        self._loop = bluez_link.Loop()
        self._session = None
        self._status = EXIT_OK

    def run(self):
        self._loop.on_terminate(self._on_end_of_input)
        self._loop.read_lines(sys.stdin.fileno(), self._on_line, self._on_end_of_input)
        try:
            self._desk.watch(self._loop, self._on_ready, self._on_lost)
            self._loop.run()
        except Exception:
            # Whatever went wrong, the Desk is told to stop on the way out.
            self._stop_desk()
            raise
        return self._status

    def _stop_desk(self):
        if self._session is None:
            return
        try:
            self._session.close()
        except Exception:
            traceback.print_exc()

    def _on_ready(self, link):
        self._session = DeskSession(link, self._loop, emit)
        self._session.start()

    def _on_line(self, line):
        if not line.strip():
            return
        if self._session is None:
            emit({"event": "error", "reason": "not-ready", "command": line})
        else:
            self._session.command(line)

    def _on_end_of_input(self):
        if self._session is not None:
            self._session.close()
        self._loop.stop()

    def _on_lost(self, fault):
        # The link is shut, so closing the session writes nothing; it ends a
        # Glide for the shell. The Desk stops by itself within about a
        # second of the last move or target it was sent.
        if self._session is not None:
            self._session.close()
        if fault is None:
            emit({"event": "disconnected"})
        else:
            print(f"lost the Desk: {fault}", file=sys.stderr)
            emit({"event": "error", "reason": "link-failed"})
            self._status = EXIT_ERROR
        self._loop.stop()


def main(arguments):
    if arguments != ["discover"] and not (len(arguments) == 2 and arguments[0] == "serve"):
        sys.stderr.write(USAGE)
        emit({"event": "error", "reason": "usage"})
        return EXIT_USAGE
    address = arguments[1] if arguments[0] == "serve" else None

    missing = missing_packages()
    if missing:
        emit({"event": "error", "reason": "missing-binding", "packages": missing})
        return EXIT_MISSING_BINDING
    from helper import bluez_link

    try:
        desk = bluez_link.Bluez().paired_desk(address)
    except bluez_link.BluetoothUnavailable as error:
        print(f"Bluetooth is unavailable: {error}", file=sys.stderr)
        emit({"event": "error", "reason": "bluetooth-unavailable"})
        return EXIT_ERROR

    if address is None:
        found = None
        if desk is not None:
            found = {"address": desk.address, "name": desk.name, "connected": desk.connected}
        emit({"event": "discovery", "desk": found})
        return EXIT_OK
    if desk is None:
        emit({"event": "error", "reason": "not-paired", "address": address})
        return EXIT_ERROR
    return Serve(bluez_link, desk).run()


def run(arguments):
    try:
        return main(arguments)
    except Exception:
        traceback.print_exc()
        emit({"event": "error", "reason": "internal"})
        return EXIT_ERROR


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
