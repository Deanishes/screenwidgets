# Volume Helper

iCUE widgets can't change Windows volume on their own. This small script does it for the
**Volume Control** widget. It runs quietly in the background and only accepts requests from
this PC (`http://localhost:51723`). It changes nothing except the default playback device's
volume and mute, and it refuses requests from websites open in your browser.

Nothing to install: it uses Windows PowerShell, which is built into Windows.

## Setup

1. Download this repo (Code → Download ZIP) and unzip it somewhere permanent,
   for example `Documents\screenwidgets`. Don't run it from inside the ZIP.
2. Open `helpers\volume` and double-click **`install-startup.cmd`**.
   It starts the helper now and every time you sign in to Windows.
3. Import `dist\volume-control.icuewidget` into iCUE and approve its permission
   (access to `localhost` port 51723).

If Windows SmartScreen warns about the `.cmd` file, choose **More info → Run anyway**.

## Other options

- `start-volume-helper.cmd`: start it once, without adding it to startup.
- `uninstall-startup.cmd`: stop it and remove it from startup.
- To see what it's doing, run it in a window:
  `powershell -ExecutionPolicy Bypass -File VolumeHelper.ps1`

If you move the folder, run `install-startup.cmd` again so the startup entry points to the new place.
