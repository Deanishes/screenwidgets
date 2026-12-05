# Screen Widgets

Custom iCUE HTML widgets for a CORSAIR Xeneon Edge (and possibly other CORSAIR LCDs).

## How work happens here

- Use the `icue-widget-builder` skill (in `.claude/skills/`) for any widget work. Its `docs/` folder is the source of truth for the iCUE widget API.
- One widget per folder under `widgets/<WidgetName>/` (manifest.json, index.html, assets).
- Packaged `.icuewidget` files go in `dist/` and are committed, so the owner can download them on their Windows PC and import them into iCUE.
- The owner tests on the real Xeneon Edge; Claude tests in a headless browser (Playwright/Chromium is preinstalled) and with `icuewidget validate` / `icuewidget package`.

## Tooling

- `icuewidget` CLI (npm `icuewidget-cli`, 0.5.0+). If missing: `npm install -g icuewidget-cli`.
- `icuewidget init` is interactive only and fails in a non-interactive shell: write widget files from the skill's templates instead.
