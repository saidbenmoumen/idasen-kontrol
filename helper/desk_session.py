from helper import desk_codec


class DeskSession:
    def __init__(self, link, timers, emit):
        self._link = link
        self._timers = timers
        self._emit = emit

    def start(self):
        self._link.subscribe(desk_codec.CONFIGURATION_CHARACTERISTIC, self._on_configuration)
        self._link.write(
            desk_codec.CONFIGURATION_CHARACTERISTIC,
            desk_codec.encode_configuration_query(desk_codec.BASE_HEIGHT_QUERY),
        )

    def _on_configuration(self, reply):
        base = desk_codec.decode_base_height(reply)
        self._emit(
            {"event": "desk", "name": self._link.name, "address": self._link.address, "base": base}
        )
