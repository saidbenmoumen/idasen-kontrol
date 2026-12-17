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

UP = (MOVE, bytes.fromhex("4700"))
DOWN = (MOVE, bytes.fromhex("4600"))
STOP = (MOVE, bytes.fromhex("ff00"))
WAKE = (MOVE, bytes.fromhex("fe00"))
GLIDE_STOP = (GLIDE, bytes.fromhex("0180"))


def target(hex_bytes):
    return (GLIDE, bytes.fromhex(hex_bytes))


def height_frame(offset, speed=0):
    return struct.pack("<Hh", offset, speed)


class FakeLink:
    name = "Desk 0936"
    address = "DE:AC:1F:C5:EE:08"

    def __init__(self, timers, offset=737):
        self.writes = []
        self.frame = height_frame(offset)
        self.reads = 0
        # How long a write or a read blocks: about 100 for the real Desk.
        self.call_ms = 0
        self._timers = timers
        self._subscribers = {}

    def write(self, uuid, data):
        self._timers.pass_time(self.call_ms)
        self.writes.append((uuid, bytes(data)))

    def read(self, uuid):
        if uuid != HEIGHT:
            raise AssertionError(f"unexpected read of {uuid}")
        self._timers.pass_time(self.call_ms)
        self.reads += 1
        return self.frame

    def subscribe(self, uuid, callback):
        self._subscribers[uuid] = callback

    def notify(self, uuid, data):
        self._subscribers[uuid](data)

    def report(self, offset, speed=0):
        self.frame = height_frame(offset, speed)
        self.notify(HEIGHT, self.frame)

    def rest_at(self, offset):
        """Stand still without a notification, as the Desk does at rest."""
        self.frame = height_frame(offset)

    def move_to(self, offset, speed):
        """Keep moving without a notification."""
        self.frame = height_frame(offset, speed)


class FakeTimers:
    def __init__(self):
        self._now = 0
        self._timers = {}
        self._handles = 0

    def now(self):
        return self._now

    def pass_time(self, ms):
        """Time spent inside a callback, which no timer interrupts."""
        self._now += ms

    def after(self, ms, callback):
        return self._add(ms, None, callback)

    def every(self, ms, callback):
        return self._add(ms, ms, callback)

    def cancel(self, handle):
        # Strict on purpose: cancelling a timer that already fired or was
        # already cancelled is a KeyError, as it would be a warning in GLib.
        del self._timers[handle]

    def advance(self, ms):
        end = self._now + ms
        while True:
            due = [(timer[0], handle) for handle, timer in self._timers.items() if timer[0] <= end]
            if not due:
                break
            at, handle = min(due)
            # A timer that came due during a slow callback runs late, and a
            # repeating one is next due an interval after it ran, as in GLib.
            self._now = max(self._now, at)
            timer = self._timers[handle]
            if timer[1] is None:
                del self._timers[handle]
            else:
                timer[0] = self._now + timer[1]
            timer[2]()
        self._now = max(self._now, end)

    def _add(self, ms, interval, callback):
        self._handles += 1
        self._timers[self._handles] = [self._now + ms, interval, callback]
        return self._handles


class SessionTestCase(unittest.TestCase):
    def setUp(self):
        self.timers = FakeTimers()
        self.link = FakeLink(self.timers)
        self.events = []
        self.event_times = []
        self.session = DeskSession(self.link, self.timers, self.record)

    def record(self, event):
        json.dumps(event)
        self.events.append(event)
        self.event_times.append(self.timers.now())

    def time_of(self, event):
        return self.event_times[self.events.index(event)]

    def start(self):
        self.session.start()
        self.link.notify(CONFIGURATION, BASE_REPLY)
        self.events.clear()
        self.event_times.clear()
        self.link.writes.clear()
        self.link.reads = 0

    def glide_events(self):
        return [event for event in self.events if event["event"] == "glide"]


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

    def test_reads_the_height_once_the_base_is_known(self):
        self.session.start()
        self.link.notify(CONFIGURATION, BASE_REPLY)

        self.assertEqual(self.events[1:], [{"event": "height", "height": 698.7, "moving": False}])

    def test_falls_back_to_620_mm_when_the_base_query_gets_no_reply(self):
        self.session.start()
        self.timers.advance(999)
        self.assertEqual(self.events, [])

        self.timers.advance(1)

        self.assertEqual(
            self.events,
            [
                {"event": "desk", "name": "Desk 0936", "address": "DE:AC:1F:C5:EE:08", "base": 620.0},
                {"event": "height", "height": 693.7, "moving": False},
            ],
        )

    def test_falls_back_when_the_reply_cannot_be_read(self):
        self.session.start()
        self.link.notify(CONFIGURATION, bytes.fromhex("0003016a18"))

        self.assertEqual(self.events[0]["base"], 620.0)

    def test_reports_the_desk_only_once(self):
        self.session.start()
        self.link.notify(CONFIGURATION, BASE_REPLY)
        self.link.notify(CONFIGURATION, bytes.fromhex("0103013818"))
        self.timers.advance(5000)

        self.assertEqual([event["event"] for event in self.events], ["desk", "height"])
        self.assertEqual(self.events[0]["base"], 625.0)

    def test_a_reply_after_the_fallback_is_ignored(self):
        self.session.start()
        self.timers.advance(1000)
        self.link.notify(CONFIGURATION, BASE_REPLY)

        self.assertEqual([event["event"] for event in self.events], ["desk", "height"])
        self.assertEqual(self.events[0]["base"], 620.0)


class HeightTest(SessionTestCase):
    def test_reports_the_height_and_that_the_desk_is_moving(self):
        self.start()
        self.link.report(1000, speed=-100)

        self.assertEqual(self.events, [{"event": "height", "height": 725.0, "moving": True}])

    def test_reports_the_desk_coming_to_rest(self):
        self.start()
        self.link.report(0, speed=0)

        self.assertEqual(self.events, [{"event": "height", "height": 625.0, "moving": False}])

    def test_ignores_a_frame_it_cannot_read(self):
        self.start()
        self.link.notify(HEIGHT, bytes.fromhex("e10200"))

        self.assertEqual(self.events, [])

    def test_reports_no_height_before_the_base_is_known(self):
        self.session.start()
        self.link.report(1000, speed=-100)

        self.assertEqual(self.events, [])


class ComingToRestTest(SessionTestCase):
    """The Desk does not always send a last frame saying that it stopped."""

    def test_asks_the_desk_once_it_has_gone_quiet_after_a_nudge(self):
        self.start()
        self.session.command("nudge up")
        self.link.report(800, speed=300)
        self.link.report(812, speed=40)
        self.link.rest_at(815)
        self.timers.advance(499)
        self.assertEqual(self.events[-1], {"event": "height", "height": 706.2, "moving": True})

        self.timers.advance(1)

        self.assertEqual(self.events[-1], {"event": "height", "height": 706.5, "moving": False})
        self.assertEqual(self.link.writes, [UP])

    def test_asks_after_a_hold_and_after_a_move_with_the_paddle(self):
        for command in ("hold up", None):
            with self.subTest(command=command):
                self.setUp()
                self.start()
                if command:
                    self.session.command(command)
                    self.session.command("release")
                self.link.report(812, speed=40)
                self.link.rest_at(815)
                self.timers.advance(500)

                self.assertEqual(self.events[-1], {"event": "height", "height": 706.5, "moving": False})

    def test_asks_after_a_glide_that_was_stopped(self):
        self.start()
        self.session.command("glide 720")
        self.link.report(812, speed=300)
        self.session.command("stop")
        self.link.rest_at(815)
        self.timers.advance(500)

        self.assertEqual(self.events[-1], {"event": "height", "height": 706.5, "moving": False})

    def test_does_not_ask_while_frames_keep_arriving(self):
        self.start()
        for offset in range(740, 900, 4):
            self.link.report(offset, speed=40)
            self.timers.advance(400)
        self.link.report(900, speed=0)
        self.timers.advance(60000)

        self.assertEqual(self.link.reads, 0)

    def test_asks_nothing_of_a_desk_at_rest(self):
        self.start()
        self.timers.advance(60000)
        self.link.report(800, speed=0)
        self.timers.advance(60000)

        self.assertEqual(self.link.reads, 0)

    def test_asks_once_when_the_answer_is_that_the_desk_rests(self):
        self.start()
        self.link.report(812, speed=40)
        self.link.rest_at(815)
        self.timers.advance(60000)

        self.assertEqual(self.link.reads, 1)

    def test_asks_again_while_the_answer_is_that_the_desk_moves(self):
        self.start()
        self.link.report(800, speed=300)
        self.link.move_to(900, speed=300)
        self.timers.advance(500)
        self.assertEqual(self.events[-1], {"event": "height", "height": 715.0, "moving": True})

        self.link.move_to(1000, speed=100)
        self.timers.advance(500)
        self.assertEqual(self.events[-1], {"event": "height", "height": 725.0, "moving": True})

        self.link.rest_at(1010)
        self.timers.advance(500)
        self.assertEqual(self.events[-1], {"event": "height", "height": 726.0, "moving": False})

    def test_gives_up_on_a_desk_that_never_answers_that_it_rests(self):
        self.start()
        self.link.report(812, speed=40)
        self.timers.advance(60000)

        self.assertEqual(self.link.reads, 4)
        self.assertEqual(self.events, [{"event": "height", "height": 706.2, "moving": True}])

    def test_gives_up_on_a_desk_that_answers_with_a_new_height_each_time(self):
        self.start()
        self.link.report(812, speed=40)
        for offset in range(813, 833):
            self.link.move_to(offset, speed=40)
            self.timers.advance(500)

        self.assertEqual(self.link.reads, 4)
        self.assertEqual(self.events[-1], {"event": "height", "height": 706.6, "moving": True})

    def test_gives_up_on_a_height_that_cannot_be_read(self):
        self.start()
        self.link.report(812, speed=40)
        self.link.frame = b""
        self.timers.advance(60000)

        self.assertEqual(self.link.reads, 4)

    def test_a_frame_gives_it_as_many_tries_again(self):
        self.start()
        self.link.report(812, speed=40)
        self.timers.advance(60000)
        self.link.report(820, speed=40)
        self.link.rest_at(822)
        self.timers.advance(500)

        self.assertEqual(self.events[-1], {"event": "height", "height": 707.2, "moving": False})

    def test_the_end_of_a_glide_gives_it_as_many_tries_again(self):
        self.start()
        self.link.report(812, speed=40)
        self.timers.advance(60000)
        self.session.command("glide 720")
        self.timers.advance(200)
        self.session.command("stop")
        self.link.rest_at(815)
        self.timers.advance(500)

        self.assertEqual(self.events[-1], {"event": "height", "height": 706.5, "moving": False})

    def test_leaves_the_asking_to_a_glide_while_one_runs(self):
        self.start()
        self.session.command("glide 720")
        self.link.report(760, speed=300)
        self.link.move_to(800, speed=300)
        self.timers.advance(2000)

        # One read for each of the glide's ticks but the first, which had a frame.
        self.assertEqual(self.link.reads, 19)

    def test_does_not_ask_after_the_end_of_input(self):
        self.start()
        self.link.report(812, speed=40)
        self.session.close()
        self.timers.advance(60000)

        self.assertEqual(self.link.reads, 0)


class NudgeTest(SessionTestCase):
    def test_sends_one_move_and_no_stop(self):
        self.start()
        self.session.command("nudge up")
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [UP])

    def test_down(self):
        self.start()
        self.session.command("nudge down")
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [DOWN])


class HoldTest(SessionTestCase):
    def test_repeats_the_move_while_the_heartbeat_keeps_arriving(self):
        self.start()
        self.session.command("hold up")
        self.assertEqual(self.link.writes, [UP])

        for _ in range(5):
            self.timers.advance(200)
            self.session.command("hold up")

        self.assertEqual(self.link.writes, [UP] * 6)

    def test_stops_on_release(self):
        self.start()
        self.session.command("hold down")
        self.timers.advance(200)
        self.session.command("release")
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [DOWN, DOWN, STOP])

    def test_release_without_a_hold_writes_nothing(self):
        self.start()
        self.session.command("release")

        self.assertEqual(self.link.writes, [])

    def test_stops_when_the_heartbeat_lapses(self):
        self.start()
        self.session.command("hold up")
        self.timers.advance(499)
        self.assertNotIn(STOP, self.link.writes)

        self.timers.advance(1)
        self.assertEqual(self.link.writes, [UP, UP, UP, STOP])

        self.timers.advance(5000)
        self.assertEqual(self.link.writes, [UP, UP, UP, STOP])

    def test_a_heartbeat_postpones_the_lapse(self):
        self.start()
        self.session.command("hold up")
        self.timers.advance(400)
        self.session.command("hold up")
        self.timers.advance(499)
        self.assertNotIn(STOP, self.link.writes)

        self.timers.advance(1)
        self.assertEqual(self.link.writes[-1], STOP)

    def test_release_after_a_lapse_writes_nothing_more(self):
        self.start()
        self.session.command("hold up")
        self.timers.advance(500)
        self.link.writes.clear()
        self.session.command("release")

        self.assertEqual(self.link.writes, [])

    def test_a_hold_after_a_lapse_moves_again(self):
        self.start()
        self.session.command("hold up")
        self.timers.advance(500)
        self.link.writes.clear()
        self.session.command("hold up")
        self.timers.advance(200)

        self.assertEqual(self.link.writes, [UP, UP])

    def test_changing_direction_moves_the_other_way_at_once(self):
        self.start()
        self.session.command("hold up")
        self.timers.advance(100)
        self.session.command("hold down")
        self.timers.advance(200)

        self.assertEqual(self.link.writes, [UP, DOWN, DOWN])


class StopTest(SessionTestCase):
    def test_stops_the_desk_whatever_it_is_doing(self):
        self.start()
        self.session.command("stop")

        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP])

    def test_ends_a_hold(self):
        self.start()
        self.session.command("hold up")
        self.session.command("stop")
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [UP, STOP, GLIDE_STOP])


class GlideTest(SessionTestCase):
    # With the base at 625.0 mm, 720.0 mm is offset 950, which is b6 03 on the wire.

    def test_wakes_stops_then_repeats_the_target(self):
        self.start()
        self.session.command("glide 720")

        self.assertEqual(self.events, [{"event": "glide", "state": "started", "target": 720.0}])
        self.assertEqual(self.link.writes, [WAKE, STOP, target("b603")])

        self.link.report(760, speed=300)
        self.timers.advance(100)
        self.link.report(790, speed=300)
        self.timers.advance(100)

        self.assertEqual(self.link.writes, [WAKE, STOP] + [target("b603")] * 3)
        self.assertEqual(self.glide_events(), [{"event": "glide", "state": "started", "target": 720.0}])

    def test_arrives_when_the_desk_rests_at_the_target(self):
        self.start()
        self.session.command("glide 720")
        self.link.report(800, speed=300)
        self.timers.advance(100)
        self.link.report(950, speed=0)
        self.timers.advance(100)

        self.assertEqual(
            self.glide_events(),
            [
                {"event": "glide", "state": "started", "target": 720.0},
                {"event": "glide", "state": "arrived", "target": 720.0},
            ],
        )
        self.assertEqual(self.link.writes, [WAKE, STOP, target("b603"), target("b603"), STOP, GLIDE_STOP])

        self.timers.advance(5000)
        self.assertEqual(len(self.link.writes), 6)
        self.assertEqual(len(self.glide_events()), 2)

    def test_arrives_even_when_the_desk_sends_no_final_frame(self):
        self.start()
        self.session.command("glide 720")
        self.link.report(940, speed=120)
        self.timers.advance(100)
        self.link.rest_at(950)
        self.timers.advance(100)

        self.assertEqual(self.glide_events()[-1], {"event": "glide", "state": "arrived", "target": 720.0})
        self.assertIn({"event": "height", "height": 720.0, "moving": False}, self.events)

    def test_arrives_at_once_when_the_desk_is_already_there(self):
        self.link.rest_at(950)
        self.start()
        self.session.command("glide 720")
        self.timers.advance(100)

        self.assertEqual(
            self.events,
            [
                {"event": "glide", "state": "started", "target": 720.0},
                {"event": "glide", "state": "arrived", "target": 720.0},
            ],
        )

    def test_does_not_read_the_height_while_frames_keep_arriving(self):
        self.start()
        self.session.command("glide 720")
        self.link.read = None
        for offset in (760, 790, 820):
            self.link.report(offset, speed=300)
            self.timers.advance(100)

        self.assertEqual(self.link.writes[-1], target("b603"))

    def test_resting_half_a_millimetre_from_the_target_counts_as_arrival(self):
        for offset in (945, 955):
            with self.subTest(offset=offset):
                self.setUp()
                self.start()
                self.session.command("glide 720")
                self.link.report(offset, speed=0)
                self.timers.advance(100)

                self.assertEqual(self.glide_events()[-1]["state"], "arrived")

    def test_resting_further_from_the_target_is_not_arrival(self):
        for offset in (944, 956):
            with self.subTest(offset=offset):
                self.setUp()
                self.start()
                self.session.command("glide 720")
                self.link.report(offset, speed=0)
                self.timers.advance(100)

                self.assertEqual(self.glide_events()[-1]["state"], "started")
                self.assertEqual(self.link.writes[-1], target("b603"))

    def test_a_target_above_the_travel_is_clamped_to_its_top(self):
        self.start()
        self.session.command("glide 2000")

        self.assertEqual(self.events, [{"event": "glide", "state": "started", "target": 1275.0}])
        self.assertEqual(self.link.writes[-1], target("6419"))

    def test_a_target_below_the_travel_is_clamped_to_the_base(self):
        self.start()
        self.session.command("glide 100")

        self.assertEqual(self.events, [{"event": "glide", "state": "started", "target": 625.0}])
        self.assertEqual(self.link.writes[-1], target("0000"))

    def test_any_height_a_desk_could_stand_at_is_a_target(self):
        for height, clamped in (("0", 625.0), ("3000", 1275.0)):
            with self.subTest(height=height):
                self.setUp()
                self.start()
                self.session.command("glide " + height)

                self.assertEqual(self.events, [{"event": "glide", "state": "started", "target": clamped}])

    def test_a_clamped_glide_arrives_at_the_end_of_the_travel(self):
        self.start()
        self.session.command("glide 2000")
        self.link.report(6500, speed=0)
        self.timers.advance(100)

        self.assertEqual(self.glide_events()[-1], {"event": "glide", "state": "arrived", "target": 1275.0})

    def test_a_height_with_tenths_of_a_millimetre(self):
        self.start()
        self.session.command("glide 698.7")

        self.assertEqual(self.events, [{"event": "glide", "state": "started", "target": 698.7}])
        self.assertEqual(self.link.writes[-1], target("e102"))


class GlideStallTest(SessionTestCase):
    STARTED = {"event": "glide", "state": "started", "target": 720.0}
    STALLED = {"event": "glide", "state": "stalled", "target": 720.0}

    def test_wakes_the_desk_again_after_a_second_at_rest_away_from_the_target(self):
        self.start()
        self.session.command("glide 720")
        self.timers.advance(900)
        self.assertEqual(self.link.writes, [WAKE, STOP] + [target("b603")] * 10)

        self.link.writes.clear()
        self.timers.advance(100)

        self.assertEqual(self.link.writes, [WAKE, STOP, target("b603")])
        self.assertEqual(self.glide_events(), [self.STARTED])

    def test_reports_stalled_after_two_recoveries(self):
        self.start()
        self.session.command("glide 720")
        self.timers.advance(2900)
        self.assertEqual(self.glide_events(), [self.STARTED])

        self.timers.advance(100)

        self.assertEqual(self.glide_events(), [self.STARTED, self.STALLED])
        self.assertEqual(self.link.writes.count(WAKE), 3)
        self.assertEqual(self.link.writes[-3:], [target("b603"), STOP, GLIDE_STOP])

        writes = len(self.link.writes)
        self.timers.advance(5000)
        self.assertEqual(len(self.link.writes), writes)
        self.assertEqual(len(self.glide_events()), 2)

    def test_a_desk_that_is_slow_to_start_is_not_recovered(self):
        self.start()
        self.session.command("glide 720")
        self.timers.advance(900)
        self.link.report(745, speed=200)
        self.timers.advance(100)
        self.link.rest_at(745)
        self.timers.advance(900)

        self.assertEqual(self.link.writes.count(WAKE), 1)

    def test_recoveries_are_counted_over_the_whole_glide(self):
        self.start()
        self.session.command("glide 720")
        for offset in (745, 753):
            self.timers.advance(1000)
            self.link.report(offset, speed=200)
            self.timers.advance(100)
            self.link.report(offset, speed=0)
        self.timers.advance(900)
        self.assertEqual(self.glide_events(), [self.STARTED])

        self.timers.advance(100)

        self.assertEqual(self.glide_events(), [self.STARTED, self.STALLED])

    def test_the_next_glide_gets_its_recoveries_back(self):
        self.start()
        self.session.command("glide 720")
        self.timers.advance(3000)
        self.events.clear()
        self.session.command("glide 720")
        self.timers.advance(2900)

        self.assertEqual(self.glide_events(), [self.STARTED])

    def test_rest_is_timed_on_the_clock_however_long_the_desk_takes_to_answer(self):
        self.start()
        self.link.call_ms = 100
        self.session.command("glide 720")
        self.timers.advance(10000)

        self.assertEqual(self.glide_events(), [self.STARTED, self.STALLED])
        self.assertEqual(self.link.writes.count(WAKE), 3)
        # Three rests of a second, each after a wake of two writes and ended
        # by a tick of a read and a write, then the two stops.
        self.assertEqual(self.time_of(self.STALLED) - self.time_of(self.STARTED), 3900)

    def test_a_height_that_cannot_be_read_counts_as_rest_away_from_the_target(self):
        self.link.frame = b""
        self.start()
        self.session.command("glide 720")
        self.timers.advance(3000)

        self.assertEqual(self.glide_events(), [self.STARTED, self.STALLED])


class GlideProgressTest(SessionTestCase):
    # 1100.0 mm is offset 4750, upwards from the Desk's 737.
    STARTED = {"event": "glide", "state": "started", "target": 1100.0}
    STALLED = {"event": "glide", "state": "stalled", "target": 1100.0}
    ARRIVED = {"event": "glide", "state": "arrived", "target": 1100.0}

    def push_and_back_off(self, seconds):
        """The Desk runs into something at offset 2000, backs off a
        millimetre and rests, too briefly for a recovery, then tries again."""
        for _ in range(seconds):
            self.link.report(2000, speed=200)
            self.timers.advance(300)
            self.link.report(1990, speed=0)
            self.timers.advance(700)

    def test_a_desk_that_keeps_moving_but_gets_no_closer_is_stalled(self):
        self.start()
        self.session.command("glide 1100")
        self.push_and_back_off(4)
        self.assertEqual(self.glide_events(), [self.STARTED])

        self.push_and_back_off(2)

        self.assertEqual(self.glide_events(), [self.STARTED, self.STALLED])
        self.assertEqual(self.link.writes.count(WAKE), 1)
        self.assertEqual(self.link.writes[-2:], [STOP, GLIDE_STOP])

        writes = len(self.link.writes)
        self.push_and_back_off(5)
        self.assertEqual(len(self.link.writes), writes)
        self.assertEqual(len(self.glide_events()), 2)

    def test_moving_away_from_the_target_is_not_getting_closer(self):
        self.start()
        self.session.command("glide 1100")
        for step in range(60):
            self.link.report(700 - step, speed=-50)
            self.timers.advance(100)

        self.assertEqual(self.glide_events(), [self.STARTED, self.STALLED])

    def test_a_slow_glide_is_not_cut_short(self):
        self.start()
        self.session.command("glide 1100")
        # Two millimetres a second: a real Glide is many times faster.
        for offset in range(740, 2000, 2):
            self.link.report(offset, speed=20)
            self.timers.advance(100)
        self.assertEqual(self.glide_events(), [self.STARTED])

        self.link.report(4750, speed=0)
        self.timers.advance(100)

        self.assertEqual(self.glide_events(), [self.STARTED, self.ARRIVED])

    def test_the_time_to_get_closer_starts_again_with_each_glide(self):
        self.start()
        self.session.command("glide 1100")
        self.push_and_back_off(4)
        self.session.command("glide 1100")
        self.events.clear()
        self.push_and_back_off(4)

        self.assertEqual(self.glide_events(), [])


class GlideCancelTest(SessionTestCase):
    STARTED = {"event": "glide", "state": "started", "target": 720.0}
    CANCELLED = {"event": "glide", "state": "cancelled", "target": 720.0}

    def glide(self):
        self.start()
        self.session.command("glide 720")
        self.link.report(760, speed=300)
        self.timers.advance(100)
        self.link.writes.clear()

    def test_stop_cancels_a_glide(self):
        self.glide()
        self.session.command("stop")
        self.timers.advance(5000)

        self.assertEqual(self.glide_events(), [self.STARTED, self.CANCELLED])
        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP])

    def test_a_hold_cancels_a_glide_and_takes_over(self):
        self.glide()
        self.session.command("hold down")
        self.timers.advance(200)

        self.assertEqual(self.glide_events(), [self.STARTED, self.CANCELLED])
        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP, DOWN, DOWN])

    def test_a_nudge_cancels_a_glide_and_takes_over(self):
        self.glide()
        self.session.command("nudge up")
        self.timers.advance(5000)

        self.assertEqual(self.glide_events(), [self.STARTED, self.CANCELLED])
        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP, UP])

    def test_a_second_glide_cancels_the_first_and_starts(self):
        self.glide()
        self.session.command("glide 1100")
        self.timers.advance(100)

        self.assertEqual(
            self.glide_events(),
            [
                self.STARTED,
                self.CANCELLED,
                {"event": "glide", "state": "started", "target": 1100.0},
            ],
        )
        self.assertEqual(self.link.writes, [WAKE, STOP, target("8e12"), target("8e12")])

    def test_release_leaves_a_glide_running(self):
        self.glide()
        self.session.command("release")
        self.timers.advance(100)

        self.assertEqual(self.glide_events(), [self.STARTED])
        self.assertEqual(self.link.writes, [target("b603")])

    def test_a_glide_takes_over_from_a_hold(self):
        self.start()
        self.session.command("hold up")
        self.session.command("glide 720")
        self.link.report(760, speed=300)
        self.timers.advance(1000)

        self.assertEqual(self.link.writes[:4], [UP, WAKE, STOP, target("b603")])
        self.assertEqual(set(self.link.writes[4:]), {target("b603")})


class NudgeDuringHoldTest(SessionTestCase):
    def test_a_nudge_ends_a_hold(self):
        self.start()
        self.session.command("hold up")
        self.session.command("nudge down")
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [UP, DOWN])


class EndOfInputTest(SessionTestCase):
    def test_stops_a_hold(self):
        self.start()
        self.session.command("hold up")
        self.session.close()
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [UP, STOP, GLIDE_STOP])

    def test_cancels_a_glide(self):
        self.start()
        self.session.command("glide 720")
        self.link.writes.clear()
        self.session.close()
        self.timers.advance(5000)

        self.assertEqual(
            self.glide_events(),
            [
                {"event": "glide", "state": "started", "target": 720.0},
                {"event": "glide", "state": "cancelled", "target": 720.0},
            ],
        )
        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP])

    def test_stops_the_desk_even_when_the_session_moved_nothing(self):
        self.start()
        self.session.close()

        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP])

    def test_gives_up_waiting_for_the_base_height(self):
        self.session.start()
        self.session.close()
        self.timers.advance(5000)
        self.link.notify(CONFIGURATION, BASE_REPLY)

        self.assertEqual(self.events, [])

    def test_a_second_end_of_input_writes_nothing_more(self):
        self.start()
        self.session.close()
        self.session.close()

        self.assertEqual(self.link.writes, [STOP, GLIDE_STOP])

    def test_nothing_happens_afterwards(self):
        self.start()
        self.session.close()
        self.link.writes.clear()
        self.session.command("hold up")
        self.session.command("glide 720")
        self.link.report(760, speed=300)
        self.timers.advance(5000)

        self.assertEqual(self.link.writes, [])
        self.assertEqual(self.events, [])


class ErrorTest(SessionTestCase):
    MALFORMED = (
        "",
        "   ",
        "fly up",
        "Hold up",
        "hold",
        "hold sideways",
        "hold up now",
        "nudge",
        "nudge left",
        "release now",
        "stop everything",
        "glide",
        "glide high",
        "glide 720 mm",
        "glide nan",
        "glide inf",
        "glide 1e999",
        "glide 1e308",
        "glide -1e308",
        "glide -0.1",
        "glide 3000.1",
    )

    def test_a_malformed_command_is_reported_and_writes_nothing(self):
        for line in self.MALFORMED:
            with self.subTest(line=line):
                self.setUp()
                self.start()
                self.session.command(line)
                self.timers.advance(5000)

                self.assertEqual(
                    self.events, [{"event": "error", "reason": "unknown-command", "command": line}]
                )
                self.assertEqual(self.link.writes, [])

    def test_a_malformed_command_leaves_a_glide_running(self):
        self.start()
        self.session.command("glide 720")
        self.link.writes.clear()
        for line in self.MALFORMED:
            self.session.command(line)
        self.timers.advance(100)

        self.assertEqual(self.glide_events(), [{"event": "glide", "state": "started", "target": 720.0}])
        self.assertEqual(self.link.writes, [target("b603")])

    def test_a_malformed_command_is_not_a_heartbeat(self):
        self.start()
        self.session.command("hold up")
        self.timers.advance(400)
        for line in self.MALFORMED:
            self.session.command(line)
        self.timers.advance(100)

        self.assertEqual(self.link.writes, [UP, UP, UP, STOP])

    def test_a_glide_before_the_base_is_known_is_refused(self):
        self.session.start()
        self.link.writes.clear()
        self.session.command("glide 720")
        self.timers.advance(500)

        self.assertEqual(self.events, [{"event": "error", "reason": "not-ready", "command": "glide 720"}])
        self.assertEqual(self.link.writes, [])


if __name__ == "__main__":
    unittest.main()
