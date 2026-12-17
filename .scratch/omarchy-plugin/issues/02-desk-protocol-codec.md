# 02 — Desk protocol codec

Status: ready-for-agent
Type: task
Blocked by: 01
Spec: `../spec.md` (Modules → Desk protocol codec; Desk protocol; Height; Testing Decisions → Desk protocol codec)

## What

A pure Python module in `helper/` with no I/O and no third-party imports.

- Characteristic UUIDs and the Linak service UUID as constants.
- Encode: up, down, stop and wake commands; a **Glide** target from an offset; the **Glide** stop; a configuration query by id.
- Decode: a **Height** frame into offset (0.1 mm) and speed; a configuration reply into its id and value, including the base-height reply.
- Convert between offset and **Height** in millimetres given a base, with the 620 mm fallback base, and clamp an offset to the travel (0–6500).
- Malformed or short frames are rejected in one consistent way (callers must be able to ignore them without crashing).

## Done when

- `tests/test_desk_codec.py` covers: round-trips for targets and **Height** frames; negative speed; the captured base-height reply `01 03 01 6A 18` → 625.0 mm; short and malformed frames; clamping at both ends; an offset of 0 (lowest **Height**).
- `tests/run` exits 0.
