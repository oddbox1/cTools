# Usage

A private-use, zero-build-step worship presentation for GitHub Pages. It uses vanilla JavaScript modules, structured JSON song data, Web Audio beat scheduling, and PeerJS data channels for room sync.

## Run locally

ES modules must be served from HTTP (opening `index.html` as a `file:` URL is not supported). From this directory, run any static server, for example:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Click **Try demo split-screen** to exercise all four views locally. To test real devices, host an Operator room and enter the same four-character room code on each Presenter, Vocalist, or Instrumentalist device.

## Publish on GitHub Pages

1. Push this repository to GitHub. The `Deploy to GitHub Pages` workflow publishes the site whenever changes are pushed to `main`; it can also be started manually from the **Actions** tab.
2. In **Settings → Pages**, set the build and deployment source to **GitHub Actions**.
3. Open the Pages URL shown in the deployment workflow. No build command or dependency installation is needed.

## Room and sync notes

- The Operator hosts a room using the peer ID `downbeat-<room-code>`; choose a different four-character code if that ID is already in use.
- WebRTC media/data travels peer-to-peer, but PeerJS's public signaling service is used to establish the connection. Devices therefore need access to that signaling service as well as each other over the network. The public signaling service is not a private or guaranteed-availability service.
- The Web Audio pulse and tempo-quantized transitions use the browser clock and an NTP-style offset estimate sent over the PeerJS data channel. Queued-transition countdowns are displayed in bars and beats. Browser scheduling, background-tab throttling, device audio latency, and network jitter prevent a hard real-time guarantee. Keep the app in the foreground for best results; use **Fire now** for an immediate transition.
- For a private deployment, configure a trusted PeerJS-compatible signaling server in `sync.js` rather than relying on the public default.

## Song data and editing

Songs are canonical structured JSON in `songs.js` and local browser storage, not ChordPro text. Each section has lyric lines, and each line stores plain `lyrics` plus zero-based chord positions:

```json
{
  "lyrics": "A line of plain lyrics",
  "chords": [{ "charIndex": 0, "chord": "G" }]
}
```

The Operator can click a character in the visual lyric preview to add a chord, click a badge to change/remove it, drag a badge to another character, or edit the plain lyrics. **Edit song JSON** offers a structured JSON editor. Edits are saved in that browser's `localStorage` and broadcast to connected devices in the room; they are not uploaded to GitHub or shared automatically between different Operator browsers.

## Files

- `index.html`, `styles.css` — app shell and responsive role views.
- `app.js` — role UI, local storage, transitions, and state coordination.
- `sync.js` — PeerJS rooms, messages, and clock-offset measurement.
- `tempo.js` — BPM/tap-tempo controls, beat pulse, and downbeat scheduler.
- `chords.js`, `editor.js` — transposition/rendering and visual chord placement.
- `songs.js` — three original sample songs in structured JSON.
