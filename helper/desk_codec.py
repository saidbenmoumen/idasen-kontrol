"""Bytes exchanged with the Desk.

Offsets are whole tenths of a millimetre above the Desk's base; Heights and
bases are millimetres. Decoders return None for a frame they cannot read.
"""

import struct

LINAK_SERVICE = "99fa0001-338a-1024-8a49-009c0215f78a"
MOVE_CHARACTERISTIC = "99fa0002-338a-1024-8a49-009c0215f78a"
CONFIGURATION_CHARACTERISTIC = "99fa0011-338a-1024-8a49-009c0215f78a"
HEIGHT_CHARACTERISTIC = "99fa0021-338a-1024-8a49-009c0215f78a"
GLIDE_CHARACTERISTIC = "99fa0031-338a-1024-8a49-009c0215f78a"

MOVE_UP = b"\x47\x00"
MOVE_DOWN = b"\x46\x00"
MOVE_STOP = b"\xff\x00"
MOVE_WAKE = b"\xfe\x00"

GLIDE_STOP = b"\x01\x80"

# Carried over from the reference library; not verified on the probed Desk.
MAX_OFFSET = 6500

# Assumed by the reference library when the Desk does not report its base.
FALLBACK_BASE_MM = 620.0

BASE_HEIGHT_QUERY = 0x81

_HEIGHT_FRAME = struct.Struct("<Hh")
_BASE_HEIGHT_REPLY_SIZE = 5


def decode_height(frame):
    if len(frame) != _HEIGHT_FRAME.size:
        return None
    return _HEIGHT_FRAME.unpack(frame)


def encode_configuration_query(query_id):
    return bytes((0x7F, query_id, 0x00))


def decode_base_height(reply):
    # The reply does not echo the query id: the caller pairs it with the
    # query it last sent. Only the leading 01 (reply is valid, as the
    # reference library reads it) and the trailing value are understood.
    if len(reply) != _BASE_HEIGHT_REPLY_SIZE or reply[0] != 0x01:
        return None
    (tenths,) = struct.unpack_from("<H", reply, _BASE_HEIGHT_REPLY_SIZE - 2)
    return tenths / 10


def offset_to_height(offset, base_mm=FALLBACK_BASE_MM):
    # Sum in tenths so the result is the nearest float to a 0.1 mm step.
    return (round(base_mm * 10) + offset) / 10


def height_to_offset(height_mm, base_mm=FALLBACK_BASE_MM):
    # Clamped to the travel before rounding: a float can be too large to
    # round to a whole number.
    tenths = (height_mm - base_mm) * 10
    return round(max(0.0, min(float(MAX_OFFSET), tenths)))


def clamp_offset(offset):
    return max(0, min(MAX_OFFSET, offset))


def encode_glide_target(offset):
    return struct.pack("<H", clamp_offset(offset))
