from helper import desk_codec

BASE_QUERY_WAIT_MS = 1000
HOLD_REPEAT_MS = 200
HOLD_LAPSE_MS = 500
GLIDE_REPEAT_MS = 100
ARRIVAL_TOLERANCE = 5
STALL_MS = 1000
STALL_RECOVERIES = 2

_MOVES = {"up": desk_codec.MOVE_UP, "down": desk_codec.MOVE_DOWN}


class DeskSession:
    def __init__(self, link, timers, emit):
        self._link = link
        self._timers = timers
        self._emit = emit
        self._base = None
        self._base_wait = None
        self._closed = False
        self._hold = None
        self._hold_repeat = None
        self._hold_lapse = None
        self._glide_target = None
        self._glide_repeat = None
        self._glide_rest_ms = 0
        self._glide_recoveries = 0
        self._frame = None
        self._frame_is_fresh = False

    def start(self):
        self._link.subscribe(desk_codec.CONFIGURATION_CHARACTERISTIC, self._on_configuration)
        self._link.subscribe(desk_codec.HEIGHT_CHARACTERISTIC, self._on_height)
        self._base_wait = self._timers.after(BASE_QUERY_WAIT_MS, self._on_base_wait_over)
        self._link.write(
            desk_codec.CONFIGURATION_CHARACTERISTIC,
            desk_codec.encode_configuration_query(desk_codec.BASE_HEIGHT_QUERY),
        )

    def close(self):
        if self._closed:
            return
        self._closed = True
        if self._base_wait is not None:
            self._timers.cancel(self._base_wait)
            self._base_wait = None
        self._stop()

    def command(self, line):
        if self._closed:
            return
        words = line.split()
        if words == ["release"]:
            self._release()
        elif words == ["stop"]:
            self._stop()
        elif words[0] == "glide":
            self._glide(float(words[1]))
        elif words[0] == "nudge":
            self._nudge(words[1])
        elif words[0] == "hold":
            self._hold_on(words[1])

    def _glide(self, height):
        offset = desk_codec.clamp_offset(desk_codec.height_to_offset(height, self._base))
        self._end_hold()
        self._end_glide("cancelled")
        self._glide_target = offset
        self._emit(
            {
                "event": "glide",
                "state": "started",
                "target": desk_codec.offset_to_height(offset, self._base),
            }
        )
        self._wake()
        self._write_glide_target()
        self._frame_is_fresh = False
        self._glide_rest_ms = 0
        self._glide_recoveries = 0
        self._glide_repeat = self._timers.every(GLIDE_REPEAT_MS, self._on_glide_tick)

    def _on_glide_tick(self):
        # The Desk is silent at rest, so a tick without a frame asks it.
        if not self._frame_is_fresh:
            self._read_height()
        self._frame_is_fresh = False
        offset, speed = self._frame or (None, 0)
        if speed != 0:
            self._glide_rest_ms = 0
        elif offset is not None and abs(offset - self._glide_target) <= ARRIVAL_TOLERANCE:
            self._halt()
            self._end_glide("arrived")
            return
        else:
            self._glide_rest_ms += GLIDE_REPEAT_MS
            if self._glide_rest_ms >= STALL_MS:
                if self._glide_recoveries == STALL_RECOVERIES:
                    self._halt()
                    self._end_glide("stalled")
                    return
                self._glide_recoveries += 1
                self._glide_rest_ms = 0
                self._wake()
        self._write_glide_target()

    def _wake(self):
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_WAKE)
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_STOP)

    def _end_glide(self, state):
        if self._glide_target is None:
            return False
        target = desk_codec.offset_to_height(self._glide_target, self._base)
        self._timers.cancel(self._glide_repeat)
        self._glide_target = self._glide_repeat = None
        self._emit({"event": "glide", "state": state, "target": target})
        return True

    def _halt(self):
        self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_STOP)
        self._link.write(desk_codec.GLIDE_CHARACTERISTIC, desk_codec.GLIDE_STOP)

    def _write_glide_target(self):
        self._link.write(
            desk_codec.GLIDE_CHARACTERISTIC, desk_codec.encode_glide_target(self._glide_target)
        )

    def _stop(self):
        self._end_hold()
        self._halt()
        self._end_glide("cancelled")

    def _cancel_glide(self):
        if self._glide_target is not None:
            self._halt()
            self._end_glide("cancelled")

    def _nudge(self, direction):
        self._cancel_glide()
        self._end_hold()
        self._move(direction)

    def _release(self):
        if self._end_hold():
            self._link.write(desk_codec.MOVE_CHARACTERISTIC, desk_codec.MOVE_STOP)

    def _hold_on(self, direction):
        if self._hold != direction:
            self._cancel_glide()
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

    def _on_configuration(self, reply):
        if self._base is not None or self._closed:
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

    def _on_height(self, frame):
        self._frame_is_fresh = True
        self._take_frame(frame, repeats=True)

    def _read_height(self):
        self._take_frame(self._link.read(desk_codec.HEIGHT_CHARACTERISTIC), repeats=False)

    def _take_frame(self, frame, repeats):
        decoded = desk_codec.decode_height(bytes(frame))
        if decoded is None or self._base is None or self._closed:
            return
        if decoded == self._frame and not repeats:
            return
        offset, speed = self._frame = decoded
        self._emit(
            {
                "event": "height",
                "height": desk_codec.offset_to_height(offset, self._base),
                "moving": speed != 0,
            }
        )
