import struct

# Carried over from the reference library; not verified on the probed Desk.
MAX_OFFSET = 6500

_HEIGHT_FRAME = struct.Struct("<Hh")


def decode_height(frame):
    if len(frame) != _HEIGHT_FRAME.size:
        return None
    return _HEIGHT_FRAME.unpack(frame)


def clamp_offset(offset):
    return max(0, min(MAX_OFFSET, offset))


def encode_glide_target(offset):
    return struct.pack("<H", clamp_offset(offset))
