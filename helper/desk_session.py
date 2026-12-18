"""The movement rules for one connected Desk.

A DeskSession takes command lines and emits events, one JSON-serialisable
dict each. All Heights are millimetres; the session owns the base height.

Commands, one per line, words separated by whitespace:

    hold up | hold down    start a Hold, or keep it alive. The Desk stops
                           unless the command is repeated within
                           HOLD_LAPSE_MS.
    release                end a Hold. Leaves a Glide running.
    nudge up | nudge down  one Nudge.
    glide <mm>             Glide to a Height from 0 to MAX_HEIGHT_MM,
                           clamped to the travel.
    stop                   end any movement.

Events:

    {"event": "desk", "name": "Desk 0936", "address": "DE:AC:1F:C5:EE:08", "base": 625.0}
        Once, first. The base is 620.0 when the Desk does not report one.
        A glide command before this event is refused as "not-ready".
    {"event": "height", "height": 698.7, "moving": false}
        After the desk event, then whenever the Desk reports its Height,
        and when it is asked because it went quiet while it moved.
    {"event": "glide", "state": "started", "target": 720.0}
        The target is the Height after clamping. Each started is followed by
        exactly one event with the same target and the state "arrived",
        "cancelled" or "stalled". A Glide is stalled when the Desk rests
        short of the target through STALL_RECOVERIES recoveries, or gets no
        closer to it for PROGRESS_MS.
    {"event": "error", "reason": "unknown-command", "command": "fly up"}
        The command changed nothing. The reason is "unknown-command" or
        "not-ready".

The session reaches the Desk through a link:

    link.name, link.address     the Desk's identity
    link.write(uuid, data)      write bytes to a characteristic
    link.read(uuid)             read a characteristic's bytes
    link.subscribe(uuid, callback)
                                call callback(data) for each notification

and keeps time through timers:

    timers.after(ms, callback)  call once, returns a handle
    timers.every(ms, callback)  call repeatedly, returns a handle
    timers.cancel(handle)       called at most once per handle, never for a
                                one-shot that has fired, and sometimes for a
                                repeating timer from inside its own callback
    timers.now()                milliseconds on a clock that never goes back

Everything runs on the caller's thread. An exception raised by the link is
not caught.
"""

from helper import desk_codec

# The fallback base is 5 mm off on the probed Desk, so a slow reply is worth
# waiting for; the wait only costs time on a Desk that never answers.
BASE_QUERY_WAIT_MS = 1000

# The interval the probe used on the real Desk.
HOLD_REPEAT_MS = 200

# Rides out one missed heartbeat at that pace and still stops the Desk well
# within a second of the panel hanging.
HOLD_LAPSE_MS = 500

# One target write keeps the Desk moving for about a second; the reference
# library and the probe repeat it every 100 ms.
GLIDE_REPEAT_MS = 100

# Tenths of a millimetre. The probe accepted the same margin; the Desk
# itself arrived exactly.
ARRIVAL_TOLERANCE = 5

# How long the Desk may rest short of the target, from when it was last woken,
# before a recovery. The Desk starts moving well within this, and stops by
# itself after as long. Timed on the clock, not in ticks: a tick lasts as long
# as its calls to the Desk, about 0.1 s each.
STALL_MS = 1000

# Each recovery pushes the Desk at whatever stopped it, so few.
STALL_RECOVERIES = 2

# A Glide has to keep getting closer to its target: by PROGRESS_STEP, in
# tenths of a millimetre, within any PROGRESS_MS, or it is stalled whatever
# the Desk says of its speed. That ends a Glide the Desk keeps pushing at
# something in its way without ever resting for long enough to be recovered.
# It asks for a millimetre a second. The probed Desk was moving within half a
# second of its first target and covered tens of millimetres a second, and a
# Desk that only the second recovery gets going is closer, calls and all,
# with more than a second to spare.
PROGRESS_MS = 5000
PROGRESS_STEP = 50

# No desk stands higher. A number outside this is not a Height, and the
# command that carries it is refused before it can end a movement.
MAX_HEIGHT_MM = 3000

# The frame that says the Desk came to rest can go missing, which would leave
# it looking as if it moved for ever. So when the last frame says it moves and
# none has followed for QUIET_MS, the Height is read instead, and again until
# the answer is that the Desk rests, at most QUIET_READS times after a frame
# or a Glide.
# A moving Desk sends frames all the while and stops by itself within about a
# second of the last thing it was told, so that is time enough. A Desk at
# rest is never asked.
QUIET_MS = 500
QUIET_READS = 4

_MOVES = {"up": desk_codec.MOVE_UP, "down": desk_codec.MOVE_DOWN}


def _parse_height(word):
    try:
        height = float(word)
    except ValueError:
        return None
    return height if 0 <= height <= MAX_HEIGHT_MM else None


class DeskSession:
    def __init__(self, link, timers, emit):
        self._link = link
        self._timers = timers
        self._emit = emit
        self._closed = False
        self._base = None
        self._base_wait = None
        self._frame = None
        self._frame_is_fresh = False
        self._quiet = None
        self._quiet_reads = QUIET_READS
        self._hold = None
        self._hold_repeat = None
        self._hold_lapse = None
        self._glide_target = None
        self._glide_repeat = None
        self._glide_rest_since = 0
        self._glide_recoveries = 0
        self._glide_closest = None
        self._glide_closer_since = 0

    def start(self):
        self._link.subscribe(desk_codec.CONFIGURATION_CHARACTERISTIC, self._on_configuration)
        self._link.subscribe(desk_codec.HEIGHT_CHARACTERISTIC, self._on_height)
        self._base_wait = self._timers.after(BASE_QUERY_WAIT_MS, self._on_base_wait_over)
        self._link.write(
            desk_codec.CONFIGURATION_CHARACTERISTIC,
            desk_codec.encode_configuration_query(desk_codec.BASE_HEIGHT_QUERY),
        )

    def command(self, line):
        if self._closed:
            return
        words = line.split()
        if words in (["hold", "up"], ["hold", "down"]):
            self._hold_on(words[1])
        elif words == ["release"]:
            self._release()
        elif words in (["nudge", "up"], ["nudge", "down"]):
            self._nudge(words[1])
        elif words == ["stop"]:
            self._stop()
        elif len(words) == 2 and words[0] == "glide" and _parse_height(words[1]) is not None:
            self._glide(_parse_height(words[1]), line)
        else:
            self._refuse("unknown-command", line)

    def close(self):
        """End of input: stop any movement and go quiet."""
        if self._closed:
            return
        if self._base_wait is not None:
            self._timers.cancel(self._base_wait)
            self._base_wait = None
        self._stop()
        self._closed = True
        self._cancel_quiet()

    def _refuse(self, reason, line):
        self._emit({"event": "error", "reason": reason, "command": line})

    def _on_configuration(self, reply):
        # The reply does not name its query, so the first one after the base
        # query is taken to be the answer.
        if self._base_wait is None:
            return
        self._timers.cancel(self._base_wait)
        self._base_wait = None
        self._set_base(desk_codec.decode_base_height(bytes(reply)))

    def _on_base_wait_over(self):
        self._base_wait = None
        self._set_base(None)

    def _set_base(self, base):
        self._base = desk_codec.FALLBACK_BASE_MM if base is None else base
        self._emit(
            {
                "event": "desk",
                "name": self._link.name,
                "address": self._link.address,
                "base": self._base,
            }
        )
        self._read_height()

    def _on_height(self, data):
        frame = desk_codec.decode_height(bytes(data))
        if frame is not None:
            self._frame_is_fresh = True
            # The quiet starts again with each frame.
            self._cancel_quiet()
            self._quiet_reads = QUIET_READS
            self._report_height(frame)

    def _read_height(self):
        frame = desk_codec.decode_height(bytes(self._link.read(desk_codec.HEIGHT_CHARACTERISTIC)))
        # A read that repeats the last frame tells the shell nothing new.
        if frame is not None and frame != self._frame:
            self._report_height(frame)
        return frame

    def _report_height(self, frame):
        if self._base is None or self._closed:
            return
        self._frame = frame
        offset, speed = frame
        self._emit({"event": "height", "height": self._height(offset), "moving": speed != 0})
        self._await_rest()

    def _await_rest(self):
        moving = self._frame is not None and self._frame[1] != 0
        # A Glide's ticks do the asking while it runs.
        if not moving or self._glide_target is not None or self._quiet_reads == 0:
            self._cancel_quiet()
        elif self._quiet is None:
            self._quiet = self._timers.after(QUIET_MS, self._on_quiet)

    def _on_quiet(self):
        self._quiet = None
        self._quiet_reads -= 1
        self._read_height()
        self._await_rest()

    def _cancel_quiet(self):
        if self._quiet is not None:
            self._timers.cancel(self._quiet)
            self._quiet = None

    def _height(self, offset):
        return desk_codec.offset_to_height(offset, self._base)

    def _nudge(self, direction):
        self._end_glide("cancelled")
        self._end_hold()
        self._move(direction)

    def _hold_on(self, direction):
        if self._hold != direction:
            self._end_glide("cancelled")
            self._end_hold()
            self._hold = direction
            self._move(direction)
            self._hold_repeat = self._timers.every(HOLD_REPEAT_MS, lambda: self._move(direction))
        else:
            self._timers.cancel(self._hold_lapse)
        self._hold_lapse = self._timers.after(HOLD_LAPSE_MS, self._on_hold_lapse)

    def _on_hold_lapse(self):
        self._hold_lapse = None
        self._release()

    def _release(self):
        if self._end_hold():
            self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_STOP)

    def _end_hold(self):
        if self._hold is None:
            return False
        self._timers.cancel(self._hold_repeat)
        if self._hold_lapse is not None:
            self._timers.cancel(self._hold_lapse)
        self._hold = self._hold_repeat = self._hold_lapse = None
        return True

    def _move(self, direction):
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, _MOVES[direction])

    def _stop(self):
        self._end_hold()
        if not self._end_glide("cancelled"):
            self._halt()

    def _halt(self):
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_STOP)
        self._link.write(desk_codec.GLIDE_CHARACTERISTIC, desk_codec.GLIDE_STOP)

    def _glide(self, height, line):
        if self._base is None:
            self._refuse("not-ready", line)
            return
        target = desk_codec.height_to_offset(height, self._base)
        self._end_hold()
        # No halt: the new Glide opens with its own stop.
        self._end_glide("cancelled", halt=False)
        self._glide_target = target
        self._await_rest()
        self._glide_recoveries = 0
        self._frame_is_fresh = False
        self._emit(
            {"event": "glide", "state": "started", "target": self._height(self._glide_target)}
        )
        self._wake()
        self._glide_rest_since = self._glide_closer_since = self._timers.now()
        self._glide_closest = None
        self._write_glide_target()
        self._glide_repeat = self._timers.every(GLIDE_REPEAT_MS, self._on_glide_tick)

    def _on_glide_tick(self):
        # The Desk is silent at rest, so a tick that saw no frame asks it.
        frame = self._frame if self._frame_is_fresh else self._read_height()
        self._frame_is_fresh = False
        offset, speed = frame or (None, 0)
        now = self._timers.now()
        if offset is not None:
            distance = abs(offset - self._glide_target)
            if speed == 0 and distance <= ARRIVAL_TOLERANCE:
                self._end_glide("arrived")
                return
            if self._glide_closest is None or distance <= self._glide_closest - PROGRESS_STEP:
                self._glide_closest = distance
                self._glide_closer_since = now
        if now - self._glide_closer_since >= PROGRESS_MS:
            self._end_glide("stalled")
            return
        if speed != 0:
            self._glide_rest_since = now
        elif now - self._glide_rest_since >= STALL_MS:
            if self._glide_recoveries == STALL_RECOVERIES:
                self._end_glide("stalled")
                return
            self._glide_recoveries += 1
            self._wake()
            self._glide_rest_since = self._timers.now()
        self._write_glide_target()

    def _wake(self):
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_WAKE)
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_STOP)

    def _write_glide_target(self):
        self._link.write(
            desk_codec.GLIDE_CHARACTERISTIC, desk_codec.encode_glide_target(self._glide_target)
        )

    def _end_glide(self, state, halt=True):
        if self._glide_target is None:
            return False
        target = self._height(self._glide_target)
        self._timers.cancel(self._glide_repeat)
        self._glide_target = self._glide_repeat = None
        if halt:
            self._halt()
        self._emit({"event": "glide", "state": state, "target": target})
        self._quiet_reads = QUIET_READS
        self._await_rest()
        return True
