# Badminton Arena Online

3D mobile-first badminton for browsers (Android Chrome, iPhone Safari, desktop). Node.js + Socket.IO authoritative server, Three.js client, installable PWA.

**Honest status:** gameplay, rules, matchmaking, rooms, invite links, reconnect, rematch, pause/settings, audio, PWA are implemented and automatically tested on one machine (see `TEST_REPORT.md`). The **character art is still placeholder quality** (Mixamo soldier / casual woman, no badminton kit) – see `ASSETS_LICENSES.md`. Tests on real Android/iPhone devices and across the public internet have **not** been done.

## Features
* Modes: Random 1v1, Random 2v2, Friend room 1v1 / 2v2 (5-letter code + invite link `https://your-site/?room=CODE`), Training vs AI.
* Server-authoritative engine (`game.js`): movement, stamina, shuttle drag physics, 5 shots (smash, clear, drop, lift, net) + serve, doubles serve rotation, singles/doubles boundaries, 21-point / win-by-2 / cap 30 / best-of-3. **Training vs AI runs the same `game.js` in the browser**, so online and offline rules can't diverge.
* Reconnect (30 s grace, match pauses), forfeit on leave, rematch, new opponent.
* Pause / Resume / Settings (graphics, button size, music, sound, install), Customize (male/female, jersey-plate colour, number, name), Share Game (WhatsApp, Messenger, copy, system share), Contact.
* Generated sound effects and music (Web Audio), winner/defeat music, Home + Play again screen.
* PWA: `manifest.webmanifest`, `sw.js` (offline shell + cached models), icons incl. Apple touch icon.

## Run locally
```bash
npm install
npm start                # http://localhost:3000
```
Two phones on the same Wi-Fi: open `http://<your-PC-IP>:3000`.

## Controls
Touch: joystick (left), Smash / Clear / Drop / Lift / Net / Dash / Jump (right), ☰ pause.
Keyboard: WASD move, Space jump, J smash, K clear, L drop, I net, U lift, Shift dash, Esc/P pause.

## Deploy: GitHub → Render (free tier works)
1. Create a GitHub repo and push: `git init && git add . && git commit -m "Badminton Arena" && git branch -M main && git remote add origin https://github.com/<you>/<repo>.git && git push -u origin main`
2. On https://render.com → **New + → Blueprint** → select the repo (uses `render.yaml`), or **New + → Web Service** with Build `npm install --omit=dev`, Start `npm start`, Health check `/health`.
3. Open the `https://<name>.onrender.com` URL. Share-links and invite-links automatically use this public URL. Render provides HTTPS, which the PWA and service worker require. Free instances sleep when idle (first load ~30 s).
4. WebSockets work on Render out of the box. No database is needed.

### Install on a phone
* **Android (Chrome):** open the URL → ⋮ → *Install app*, or Settings → *Install app* inside the game.
* **iPhone (Safari):** open the URL → Share → *Add to Home Screen*.

## Tests
```bash
npm test            # rules (48) + sockets/matchmaking (34) + referenced files (18)
npm run test:ui     # 46 in-browser UI checks  (Linux: xvfb + WebKitGTK, see test/run-ui.sh)
npm run test:e2e    # two real browser instances: friend room + invite link + reconnect + rematch
```
`FAST_TEST=1` (test-only env var) makes the first point win the match so end-of-match flows can be tested quickly. Never set it in production.

## Project layout
`server.js` Socket.IO server · `game.js` shared rules engine · `public/` client (`index.html`, `chars.js` character system, `sw.js`, `manifest.webmanifest`, `assets/`, `icons/`, `vendor/`) · `test/` automated tests.

## Known limitations
Placeholder characters; no foot-IK (feet can slide slightly); no change of ends between games, no "let", no racket-net-touch fault; no accounts/leaderboard/database; no lag compensation beyond interpolation; not load-tested.

## Mobile / multiplayer update (changes)
* **Server (`server.js`)**: fixed 60 Hz simulation driven by real elapsed time (no slow-down when the host is busy); compact 30 Hz snapshots (score/clock only when they change, 2-decimal numbers, no per-message compression); inputs validated and zeroed after 0.7 s of silence; `pg` ping for RTT; room codes tolerate lowercase/spaces/dashes.
* **Client (`public/netsync.js`, `public/index.html`)**: remote players and the shuttle are drawn from a short snapshot buffer (adaptive 70-160 ms, Hermite for the shuttle); own player is predicted locally and gently reconciled; inputs are sent on change + 4 Hz heartbeat; WebSocket first, polling fallback; Training vs AI keeps its original code path.
* **Friend rooms**: the *Ready* button is re-enabled in every new room (it stayed disabled after the first match, so a second invite could not start).
* **Mobile**: camera framing shows the whole court at 4:3 .. 21:9, controls scale with screen height and respect notches/safe areas, button spacing re-laid out, automatic quality reduction on slow phones.
* **Characters**: `male.glb` / `female.glb` replaced by generated low-poly players (see `ASSETS_LICENSES.md`).

## Mobile screen / camera fix (iOS Safari)
Canvas, renderer buffer and camera aspect are now measured from the canvas' own on-screen box (ResizeObserver + visualViewport + orientationchange + per-frame check) instead of `innerWidth/innerHeight`, which differ from the fixed 100% box on iOS Safari while the toolbars move. Also: continuous FOV, camera snaps to the follow position when a match starts, iOS pinch/double-tap/input-focus zoom blocked, compact menu on short landscape screens.

## Camera update (close third-person)
`public/index.html` only: follow camera is 3.2 m high, 3.4 m behind the controlled player, looks at a fixed point 8 m ahead (no shuttle tracking), x/z clamped inside the arena, FOV 52 (slightly wider on narrow screens); hemisphere light 0.85 -> 1.0 for a brighter court/skin tone. Constants: `CAMH`, `CAMB`, `CAML`.

## Customize Controls + in-match Chat
* **Customize Controls** (Settings -> Customize Controls, menu and pause): drag, resize, hide/show each action button, spacing slider, Save / Cancel / Reset. Layout is stored in `localStorage` (`ba_ctl1`); without a saved layout the original CSS layout is used unchanged. Buttons are kept inside a permitted area (right of the joystick, below the score/menu buttons, inside safe areas).
* **Chat**: online matches only (Random 1v1/2v2, Friend Rooms 1v1/2v2), never Training vs AI. Server event `chat` -> broadcast `chat {i,n,t}`; sender identity comes from the server session, membership in the running match is checked, text is cut to 80 characters and control characters are removed, max 5 messages / 10 s and 0.6 s apart. Tests: `test/chat.js` (run via `test/run-chat.js`, part of `npm test`).
