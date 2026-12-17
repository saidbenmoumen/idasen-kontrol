#!/usr/bin/python3
"""Talks to the Desk for the shell.

    desk_helper.py discover
    desk_helper.py serve <address>

Standard output carries one JSON object per line and nothing else.
"""

import importlib
import json
import sys

USAGE = """\
usage: desk_helper.py discover
       desk_helper.py serve <address>
"""

EXIT_USAGE = 2
EXIT_MISSING_BINDING = 3

# What the BlueZ link imports, and the Arch package each comes from.
BINDINGS = (("dbus.mainloop.glib", "python-dbus"), ("gi.repository", "python-gobject"))


def emit(event):
    sys.stdout.write(json.dumps(event) + "\n")
    sys.stdout.flush()


def missing_packages():
    missing = []
    for module, package in BINDINGS:
        try:
            importlib.import_module(module)
        except ImportError as error:
            print(f"cannot import {module}: {error}", file=sys.stderr)
            missing.append(package)
    return missing


def main(arguments):
    if arguments != ["discover"] and not (len(arguments) == 2 and arguments[0] == "serve"):
        sys.stderr.write(USAGE)
        emit({"event": "error", "reason": "usage"})
        return EXIT_USAGE
    emit({"event": "error", "reason": "missing-binding", "packages": missing_packages()})
    return EXIT_MISSING_BINDING


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
