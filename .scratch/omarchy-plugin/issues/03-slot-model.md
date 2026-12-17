# 03 — Slot model

Status: resolved
Type: task
Blocked by: 01
Spec: `../spec.md` (Modules → Slot model; Slots; Testing Decisions → Slot model)

## What

A pure `.pragma library` JavaScript file at the repo root. No QML or shell imports, so it loads in Node.

- A **Slot** is a name and an absolute **Height** in millimetres.
- Name validation: required, trimmed, at most 24 characters, unique ignoring case. Validation returns a reason the panel can turn into a message (empty, too long, taken). When editing, a **Slot** does not clash with itself.
- Add, rename, set **Height**, delete. Each returns a new list; nothing mutates its input.
- Ordering by **Height**, lowest first, stable for equal **Heights**.
- Lookup by name ignoring case.
- Current **Slot**: the nearest one within 5 mm of a live **Height**, or none.
- Read from and write to the stored form. Missing, malformed or partly bad stored data yields the valid **Slots** and never throws.
- A **Slot** at the lowest **Height** (offset 0) behaves like any other.

## Done when

- `tests/test_slots.js` loads the library by stripping the pragma and evaluating it in a fresh `node:vm` context, and covers every bullet above, including the tolerance boundary at exactly 5 mm and just beyond.
- `tests/run` exits 0.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `078bc45`. Done.
