# Cast Helper

Connects the **Send to Xeneon Edge** Chrome extension to the **YouTube Cast** widget.
It runs quietly in the background and only accepts requests from this PC
(`http://localhost:51724`). It also serves the video player page the widget shows,
because YouTube won't play embedded videos in a page without a normal web address.

It refuses requests from websites open in your browser, so only the extension and the
widget can control it. Nothing to install: it uses Windows PowerShell, which is built
into Windows.

## Setup

1. Download this repo (Code → Download ZIP) and unzip it somewhere permanent,
   for example `Documents\screenwidgets`. Don't run it from inside the ZIP.
2. Open `helpers\cast` and double-click **`install-startup.cmd`**.
   It starts the helper now and every time you sign in to Windows.
3. Import `dist\youtube-cast.icuewidget` into iCUE and approve its permissions
   (this PC on port 51724, YouTube's video servers, and sound).
4. Install the Chrome extension: see `extensions/send-to-edge/README.md`.

If Windows SmartScreen warns about the `.cmd` file, choose **More info → Run anyway**.

## Other options

- `start-cast-helper.cmd`: start it once, without adding it to startup.
- `uninstall-startup.cmd`: stop it and remove it from startup.
- To see what it's doing, run it in a window:
  `powershell -ExecutionPolicy Bypass -File CastHelper.ps1`

If you move the folder, run `install-startup.cmd` again so the startup entry points to the new place.
