import unittest

from helper import desk_codec


class WireConstantsTest(unittest.TestCase):
    def test_desk_is_identified_by_the_linak_service(self):
        self.assertEqual(desk_codec.LINAK_SERVICE, "99fa0001-338a-1024-8a49-009c0215f78a")

    def test_characteristics(self):
        self.assertEqual(desk_codec.MOVE_CHARACTERISTIC, "99fa0002-338a-1024-8a49-009c0215f78a")
        self.assertEqual(desk_codec.HEIGHT_CHARACTERISTIC, "99fa0021-338a-1024-8a49-009c0215f78a")
        self.assertEqual(desk_codec.GLIDE_CHARACTERISTIC, "99fa0031-338a-1024-8a49-009c0215f78a")
        self.assertEqual(
            desk_codec.CONFIGURATION_CHARACTERISTIC, "99fa0011-338a-1024-8a49-009c0215f78a"
        )

    def test_move_commands(self):
        self.assertEqual(desk_codec.MOVE_UP, bytes.fromhex("4700"))
        self.assertEqual(desk_codec.MOVE_DOWN, bytes.fromhex("4600"))
        self.assertEqual(desk_codec.MOVE_STOP, bytes.fromhex("ff00"))
        self.assertEqual(desk_codec.MOVE_WAKE, bytes.fromhex("fe00"))

    def test_glide_stop(self):
        self.assertEqual(desk_codec.GLIDE_STOP, bytes.fromhex("0180"))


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


class GlideTargetTest(unittest.TestCase):
    def test_target_is_the_offset_little_endian(self):
        self.assertEqual(desk_codec.encode_glide_target(737), bytes.fromhex("e102"))

    def test_target_at_the_lowest_height(self):
        self.assertEqual(desk_codec.encode_glide_target(0), bytes.fromhex("0000"))

    def test_target_at_the_top_of_the_travel(self):
        self.assertEqual(desk_codec.encode_glide_target(6500), bytes.fromhex("6419"))

    def test_target_reads_back_as_the_height_frame_of_a_desk_that_arrived(self):
        for offset in (0, 1, 255, 256, 737, 6500):
            with self.subTest(offset=offset):
                frame = desk_codec.encode_glide_target(offset) + bytes.fromhex("0000")
                self.assertEqual(desk_codec.decode_height(frame), (offset, 0))


class TravelTest(unittest.TestCase):
    def test_offset_inside_the_travel_is_kept(self):
        for offset in (0, 1, 737, 6499, 6500):
            with self.subTest(offset=offset):
                self.assertEqual(desk_codec.clamp_offset(offset), offset)

    def test_offset_below_the_travel_clamps_to_the_lowest_height(self):
        self.assertEqual(desk_codec.clamp_offset(-1), 0)
        self.assertEqual(desk_codec.clamp_offset(-6500), 0)

    def test_offset_above_the_travel_clamps_to_the_top(self):
        self.assertEqual(desk_codec.clamp_offset(6501), 6500)
        self.assertEqual(desk_codec.clamp_offset(70000), 6500)

    def test_glide_target_outside_the_travel_is_clamped_on_the_wire(self):
        self.assertEqual(desk_codec.encode_glide_target(-1), bytes.fromhex("0000"))
        self.assertEqual(desk_codec.encode_glide_target(7000), bytes.fromhex("6419"))
        self.assertEqual(desk_codec.encode_glide_target(70000), bytes.fromhex("6419"))


class HeightTest(unittest.TestCase):
    def test_height_is_the_base_plus_the_offset(self):
        self.assertEqual(desk_codec.offset_to_height(737, 625.0), 698.7)

    def test_offset_zero_is_the_lowest_height(self):
        self.assertEqual(desk_codec.offset_to_height(0, 625.0), 625.0)

    def test_top_of_the_travel(self):
        self.assertEqual(desk_codec.offset_to_height(6500, 625.0), 1275.0)

    def test_base_falls_back_to_620_mm(self):
        self.assertEqual(desk_codec.offset_to_height(0), 620.0)
        self.assertEqual(desk_codec.offset_to_height(737), 693.7)

    def test_offset_is_the_height_above_the_base_in_tenths_of_a_millimetre(self):
        self.assertEqual(desk_codec.height_to_offset(698.7, 625.0), 737)

    def test_lowest_height_is_offset_zero(self):
        self.assertEqual(desk_codec.height_to_offset(625.0, 625.0), 0)

    def test_offset_uses_the_fallback_base(self):
        self.assertEqual(desk_codec.height_to_offset(693.7), 737)

    def test_offset_is_a_whole_number_of_steps(self):
        offset = desk_codec.height_to_offset(1127.3, 625.0)
        self.assertEqual(offset, 5023)
        self.assertIsInstance(offset, int)

    def test_height_outside_the_travel_is_the_nearest_end_of_it(self):
        self.assertEqual(desk_codec.height_to_offset(600.0, 625.0), 0)
        self.assertEqual(desk_codec.height_to_offset(1300.0, 625.0), 6500)

    def test_no_finite_height_is_too_large_to_convert(self):
        self.assertEqual(desk_codec.height_to_offset(1e308, 625.0), 6500)
        self.assertEqual(desk_codec.height_to_offset(-1e308, 625.0), 0)
        self.assertEqual(desk_codec.height_to_offset(1.7976931348623157e308), 6500)

    def test_every_offset_in_the_travel_survives_the_trip_through_height(self):
        for base_mm in (620.0, 625.0, 612.3):
            for offset in range(0, 6501):
                height_mm = desk_codec.offset_to_height(offset, base_mm)
                if desk_codec.height_to_offset(height_mm, base_mm) != offset:
                    self.fail(f"offset {offset} on base {base_mm} came back changed")


class ConfigurationTest(unittest.TestCase):
    def test_query_carries_the_id_between_fixed_bytes(self):
        self.assertEqual(desk_codec.encode_configuration_query(0x81), bytes.fromhex("7f8100"))
        self.assertEqual(desk_codec.encode_configuration_query(0x80), bytes.fromhex("7f8000"))

    def test_base_height_query_is_id_81(self):
        self.assertEqual(
            desk_codec.encode_configuration_query(desk_codec.BASE_HEIGHT_QUERY),
            bytes.fromhex("7f8100"),
        )

    def test_base_height_reply_captured_from_the_desk(self):
        self.assertEqual(desk_codec.decode_base_height(bytes.fromhex("0103016a18")), 625.0)

    def test_base_height_reply_of_the_fallback_base(self):
        self.assertEqual(desk_codec.decode_base_height(bytes.fromhex("0103013818")), 620.0)

    def test_short_base_height_reply_is_rejected(self):
        for reply in ("", "01", "0103", "010301", "0103016a"):
            with self.subTest(reply=reply):
                self.assertIsNone(desk_codec.decode_base_height(bytes.fromhex(reply)))

    def test_long_base_height_reply_is_rejected(self):
        self.assertIsNone(desk_codec.decode_base_height(bytes.fromhex("0103016a1800")))

    def test_base_height_reply_not_marked_valid_is_rejected(self):
        self.assertIsNone(desk_codec.decode_base_height(bytes.fromhex("0003016a18")))


if __name__ == "__main__":
    unittest.main()
