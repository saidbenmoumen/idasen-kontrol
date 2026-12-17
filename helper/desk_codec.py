import struct


def decode_height(frame):
    return struct.unpack("<Hh", frame)
