#!/usr/bin/python3
"""Talks to the Desk for the shell.

    desk_helper.py discover
    desk_helper.py serve <address>

Standard output carries one JSON object per line and nothing else.
"""

import json
import sys

USAGE = """\
usage: desk_helper.py discover
       desk_helper.py serve <address>
"""

EXIT_USAGE = 2


def emit(event):
    sys.stdout.write(json.dumps(event) + "\n")
    sys.stdout.flush()


def main(arguments):
    sys.stderr.write(USAGE)
    emit({"event": "error", "reason": "usage"})
    return EXIT_USAGE


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
