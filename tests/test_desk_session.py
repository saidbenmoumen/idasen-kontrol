import json
import struct
import unittest

from helper import desk_codec
from helper.desk_session import DeskSession

MOVE = desk_codec.MOVE_CHARACTERISTIC
HEIGHT = desk_codec.HEIGHT_CHARACTERISTIC
GLIDE = desk_codec.GLIDE_CHARACTERISTIC
CONFIGURATION = desk_codec.CONFIGURATION_CHARACTERISTIC

# Captured from the Desk: a base height of 625.0 mm.
BASE_REPLY = bytes.fromhex("0103016a18")


def height_frame(offset, speed=0):
    return struct.pack("<Hh", offset, speed)


class FakeLink:
    name = "Desk 0936"
    address = "DE:AC:1F:C5:EE:08"

    def __init__(self, offset=737):
        self.writes = []
        self.frame = height_frame(offset)
        self._subscribers = {}

    def write(self, uuid, data):
        self.writes.append((uuid, bytes(data)))

    def read(self, uuid):
        if uuid != HEIGHT:
            raise AssertionError(f"unexpected read of {uuid}")
        return self.frame

    def subscribe(self, uuid, callback):
        self._subscribers[uuid] = callback

    def notify(self, uuid, data):
        self._subscribers[uuid](data)


class FakeTimers:
    def __init__(self):
        self.now = 0
        self._timers = {}
        self._handles = 0

    def after(self, ms, callback):
        return self._add(ms, None, callback)

    def every(self, ms, callback):
        return self._add(ms, ms, callback)

    def cancel(self, handle):
        # Strict on purpose: cancelling a timer that already fired or was
        # already cancelled is a KeyError, as it would be a warning in GLib.
        del self._timers[handle]

    def advance(self, ms):
        end = self.now + ms
        while True:
            due = [(timer[0], handle) for handle, timer in self._timers.items() if timer[0] <= end]
            if not due:
                break
            self.now, handle = min(due)
            timer = self._timers[handle]
            if timer[1] is None:
                del self._timers[handle]
            else:
                timer[0] += timer[1]
            timer[2]()
        self.now = end

    def _add(self, ms, interval, callback):
        self._handles += 1
        self._timers[self._handles] = [self.now + ms, interval, callback]
        return self._handles


class SessionTestCase(unittest.TestCase):
    def setUp(self):
        self.link = FakeLink()
        self.timers = FakeTimers()
        self.events = []
        self.session = DeskSession(self.link, self.timers, self.record)

    def record(self, event):
        json.dumps(event)
        self.events.append(event)


class StartTest(SessionTestCase):
    def test_queries_the_base_height_and_reports_the_desk(self):
        self.session.start()
        self.assertEqual(self.link.writes, [(CONFIGURATION, bytes.fromhex("7f8100"))])
        self.assertEqual(self.events, [])

        self.link.notify(CONFIGURATION, BASE_REPLY)

        self.assertEqual(
            self.events[0],
            {"event": "desk", "name": "Desk 0936", "address": "DE:AC:1F:C5:EE:08", "base": 625.0},
        )


if __name__ == "__main__":
    unittest.main()
