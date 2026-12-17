import struct

_HEIGHT_FRAME = struct.Struct("<Hh")


def decode_height(frame):
    if len(frame) != _HEIGHT_FRAME.size:
        return None
    return _HEIGHT_FRAME.unpack(frame)


def encode_glide_target(offset):
    return struct.pack("<H", offset)
