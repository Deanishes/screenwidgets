# Send to Xeneon Edge (Chrome extension)

Sends the YouTube video you're watching to the **YouTube Cast** widget on the Xeneon Edge,
starting where you are, and pauses it in Chrome. Needs the Cast Helper (`helpers/cast`) running.

## Install

1. In Chrome, go to `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick this folder (`extensions\send-to-edge`).
3. Optional: pin it from the puzzle-piece menu so the button is always visible.

Chrome may show a "developer mode extensions" notice at startup; that's normal for
extensions you load yourself.

## Use

- **Toolbar button:** shows what's on the Edge, with **Send this video**, **Pause/Play** and **Stop**.
- **Alt+Shift+E:** sends the current YouTube video (change it at `chrome://extensions/shortcuts`).
- **Right-click** a YouTube page or video: **Send to Xeneon Edge**.
- **Right-click** any YouTube link or thumbnail: **Send link to Xeneon Edge**.

The extension only talks to `localhost:51724` (the Cast Helper). It reads the YouTube tab
only when you send a video, to get the video's current time and title.
