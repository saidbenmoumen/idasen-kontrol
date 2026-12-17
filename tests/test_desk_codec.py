import unittest

from helper import desk_codec


class HeightFrameTest(unittest.TestCase):
    def test_frame_captured_from_the_desk_at_rest(self):
        self.assertEqual(desk_codec.decode_height(bytes.fromhex("e1020000")), (737, 0))

    def test_speed_is_signed_so_moving_down_is_negative(self):
        self.assertEqual(desk_codec.decode_height(bytes.fromhex("e8039cff")), (1000, -100))

    def test_offset_is_unsigned(self):
        self.assertEqual(desk_codec.decode_height(bytes.fromhex("ffff0100")), (65535, 1))

    def test_short_frame_is_rejected(self):
        for frame in ("", "e1", "e10200"):
            with self.subTest(frame=frame):
                self.assertIsNone(desk_codec.decode_height(bytes.fromhex(frame)))

    def test_long_frame_is_rejected(self):
        self.assertIsNone(desk_codec.decode_height(bytes.fromhex("e102000000")))


if __name__ == "__main__":
    unittest.main()
