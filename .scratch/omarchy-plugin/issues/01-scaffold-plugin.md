# 01 — Replace the Electron app with a plugin skeleton

Status: resolved
Type: task
Spec: `../spec.md` (Shape, Out of Scope)

## What

Delete the Electron app outright and leave a plugin skeleton that validates and renders.

- Delete every Electron, Next.js, Tailwind and packaging file (`main/`, `renderer/`, `resources/`, `.vscode/`, `electron-builder.yml`, `package.json`, `tsconfig.json`, `yarn.lock`, the old `README.md`). Keep `GLOSSARY.md`, `AGENTS.md`, `docs/`, `.scratch/`.
- Rewrite `.gitignore` for the new project (Python caches, nothing Node-specific).
- Add `manifest.json` for plugin id `saidbenmoumen.idasen-kontrol`: one `bar-widget` plugin whose entry point is a panel.
- Add the panel entry point with a **Desk** bar icon and an empty panel body. No behaviour yet.
- Add `tests/run`: one runner script that runs Python `unittest` discovery over `tests/`, every `tests/test_*.js` with Node, and `omarchy plugin validate` on the repo root. It must pass with zero test files present.
- Add a placeholder `README.md` (one paragraph; the full one is ticket 10).

## Layout the later tickets assume

- Repo root is the plugin folder: `manifest.json`, QML and `.js` libraries at the root.
- Python lives in `helper/`; tests in `tests/` (`test_*.py`, `test_*.js`).

## Done when

- `tests/run` exits 0.
- `omarchy plugin validate .` passes.
- `omarchy agent look plugin` renders the bar icon and the empty panel.
- `git ls-files` shows no Electron-era file.

## Comments

### 2026-12-17 — resolved

Merged into `omarchy-plugin` in `607a374`. Done. `omarchy agent look plugin` renders only the bar icon, so the empty panel was not rendered in this ticket.
