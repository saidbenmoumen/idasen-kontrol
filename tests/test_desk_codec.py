import unittest

from helper import desk_codec


class HeightFrameTest(unittest.TestCase):
    def test_frame_captured_from_the_desk_at_rest(self):
        self.assertEqual(desk_codec.decode_height(bytes.fromhex("e1020000")), (737, 0))


if __name__ == "__main__":
    unittest.main()
