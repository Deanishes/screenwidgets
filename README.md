# Screen Widgets

Custom iCUE widgets for the CORSAIR Xeneon Edge.

- `widgets/` – widget source, one folder per widget
- `dist/` – packaged `.icuewidget` files ready to import into iCUE (5.52+)
- `helpers/` – small PC-side helpers some widgets need (see each folder's README)
- `extensions/` – browser extensions that work with widgets (see each folder's README)
- `.claude/skills/icue-widget-builder/` – Corsair's [iCUE Widget Builder skill](https://github.com/Corsair-Labs/icue-widget-builder) (`docs/` is CORSAIR documentation, not MIT-licensed — keep this repo private)

## Installing a widget

Download the `.icuewidget` file from `dist/` on your PC and import it into iCUE.

## Tokyo Departures

Next departures and live delays for major Tokyo stations, using data from the
[Public Transportation Open Data Center (ODPT)](https://developer.odpt.org/).
Pick a station in the widget settings.

- **Toei lines** (Asakusa, Mita, Shinjuku, Oedo) work as soon as it's imported. ODPT serves them without a key.
- **Tokyo Metro lines** need a free ODPT key. Register at https://developer.odpt.org/signup (approval takes about 2 business days), then paste the key into the widget's **ODPT Key** setting.
- JR East isn't included. ODPT only offers its data for the limited-time Open Data Challenge, not for general use.
- Delays come from ODPT's live train positions, which refresh every 30 seconds. Line status refreshes every minute. Toei publishes its status in Japanese only, so the widget translates common phrases and marks them "(translated)".
- The data isn't guaranteed to be accurate (ODPT's terms), and the widget's footer says so.

## Mini Tokyo 3D

Embeds [minitokyo3d.com](https://minitokyo3d.com/), the open-source live 3D map of Tokyo's trains and planes, on the
Edge. Touch to pan, zoom and select trains. You can choose the language and the starting view in the widget settings.
The map and its data come from the site itself, so the widget needs an internet connection. It's touch-enabled, so it only runs on the Xeneon Edge.
