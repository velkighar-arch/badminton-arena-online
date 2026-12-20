# Test report – Badminton Arena Online v0.4.0

**Environment:** Linux container, Node 22, headless **WebKitGTK 2.52** (software WebGL) under Xvfb, socket.io-client bots. **Not used:** Chrome, Safari, real Android/iPhone devices, a public internet deployment.
Legend: **PASS** = verified by an automated test or by inspecting a rendered frame · **FAIL** = requirement not met · **NOT TESTED** = not verified.
Reproduce: `npm test`, `npm run test:ui`, `npm run test:e2e`.

## 1. Character positioning, jumping
| Item | Result | Evidence |
|---|---|---|
| Character sank into the court after Jump | **PASS (fixed)** | Root causes found & fixed: (a) landing crouch edited the Hips bone and it accumulated every frame (Hips z 106 → 29); (b) "defeat" and "idle" shared one mixer action so idle was switched off, leaving legs/arms in the last IK pose (the "backward arm", folded legs). After fix: ankle height returns to 0.08 m, hips back to 1.04–1.13 m, characters stand on the floor after landing (frames + numbers). |
| Jump height / landing | **PASS** | UI test: peak 0.56 m, no double-jump on repeated taps, y returns exactly to 0 |
| Ground contact / shadows | **PASS (visual)** | Feet on floor, cast shadow under both genders; ground-lock clamps body offset to −0.22…+0.08 m |
| Arm/leg bending backwards | **PASS** | 20+ rendered poses reviewed (ready, 6 strokes, backhand, jump, landing, win, lose) – no inverted limbs |
| Turning / sideways / backward movement animation | **NOT TESTED** (implemented: body yaw toward travel, reverse playback when retreating) |
| Foot sliding / floating feet | **NOT TESTED** (no foot-IK) |

## 2. Animations (visual check of rendered frames, both genders unless noted)
Idle PASS · Walk **NOT TESTED visually** · Run PASS · Sprint (run clip ×1.15–1.35) **NOT TESTED visually** · Jump PASS · Landing PASS · Racket-ready pose PASS · Serve PASS · Smash PASS · Clear PASS · Drop PASS · Net PASS · Lift PASS · Backhand PASS · "Defensive" = Lift/ready pose (no separate clip) · Victory: female PASS, male **plays but looks awkward** (dance re-targeted from the female file) · Defeat PASS (racket arm hangs; no mocap defeat clip). Racket follows the hand bone in every frame viewed: **PASS**. Cross-fades between idle/walk/run/win use AnimationMixer weights: **PASS** (no pops seen in frames; not measured).

## 3. Character redesign
| Item | Result |
|---|---|
| Realistic badminton athlete: jersey, shorts, socks, shoes, realistic face/hair | **FAIL – assets missing.** Only two legally fetchable rigged humans exist here (Mixamo Soldier = sci-fi armour, Michelle = casual outfit). No sportswear model could be obtained or created. |
| Male and female options, GLB + skeleton + clips, racket bone-attached | **PASS functionally** (quality is placeholder) |
| Customization | Gender ✔, jersey-colour plate ✔, number ✔, name ✔ → **PASS**. Hairstyle / skin tone / shoes / jersey design → **FAIL (not possible with these meshes)** |
The two concept images in the brief were used as targets only; nothing static was inserted into the game.

## 4. Buttons (46 in-browser checks, synthetic pointer events through the real handlers – 46/46 PASS, 0 console errors)
Joystick up/down/left/right/diagonal/analog/release PASS · Dash speed 6.4 vs 4.2 m/s + stamina drain PASS, exhausted-stamina fallback PASS · Jump PASS · Smash/Clear/Drop/Net/Lift each hit toward the opponent PASS · shot cooldown PASS · multi-touch joystick+jump PASS · Pause/Resume/Leave PASS · Settings (graphics, button size, music, sound, install, back) PASS · Customize PASS · Share/WhatsApp/Messenger/Copy/More/Close PASS · Contact PASS · Training vs AI start / Play again / Home (no auto-restart) PASS.
**Real finger touch on Android and iPhone: NOT TESTED.** Responsiveness on devices: NOT TESTED.

## 5. Training vs AI
**PASS** – uses the server engine; accelerated simulation: AI 168 returns vs scripted player 147, 38 points, games progress. Visual start screen PASS.

## 6. Online multiplayer (localhost only)
| Item | Result |
|---|---|
| Random 1v1 (queue, "Searching", cancel, match found, ready, start) | **PASS** (bots + real browser vs bot) |
| Random 2v2 (3 queued shows Searching; 4 → teams; serve validation) | **PASS** (bots + real browser + 3 bots) |
| Friend room 1v1 / 2v2, unique 5-char code, join by code (case-insensitive), full-room rejection, no start until all ready | **PASS** |
| Invitation link `/?room=CODE` opened in a second browser instance joins the intended room | **PASS** (two WebKit instances) |
| Outsider cannot join a started room; random rooms cannot be joined by code | **PASS** |
| Movement sync / hit events / score sync / final shuttle position identical on both clients | **PASS** (in-flight shuttle path not compared frame-by-frame) |
| Disconnect → "paused" banner on the other side → reconnect resumes with same seat | **PASS** |
| Match completion + Rematch (both press) → fresh match; leave = forfeit, rematch hidden | **PASS** (match shortened with test-only `FAST_TEST=1`; a real 21-point online match end-to-end was **NOT TESTED**, the scoring rules are unit-tested) |
| **Different devices on different internet connections** | **NOT TESTED** (sandbox has localhost only) |
| Android ↔ iPhone cross-device | **NOT TESTED** |
| Latency / packet loss / many concurrent rooms | **NOT TESTED** |

## 7. Badminton rules (48 unit tests on `game.js`) – PASS
Singles 5.18 m / doubles 6.10 m side lines · back line 13.4 m · serve diagonal court, even=right/odd=left, short & long service lines (doubles 5.94 m) · 21 points, win by 2, 30-point cap · best of 3 · winner serves first next game · doubles: serving side keeps the same server and swaps courts, receiving side gets serve, only the diagonal receiver may return a serve, no double hit by a side · net fault · smash clears the net from z=1.5–5.5 m, y=2.1–2.7 m (a too-low/far smash falls back to a clear). **Not implemented:** change of ends, mid-game-3 interval, "let", racket-net contact, service-height/foot faults.

## 8. Visual quality
Court/lines, net mesh with grid, posts, branded ad boards + banners, stadium lights, soft shadows (High) – **PASS (visual, headless render)**. Mobile landscape layouts at 667×375, 740×360, 844×390, 915×412 – **PASS (screenshots)**. Real-device performance – **NOT TESTED** (4 characters update in 0.65 ms/frame on a desktop CPU; phone numbers unknown). eFootball-level realism – **FAIL (see 3)**.

## 9. Other
PWA manifest, 3 icons, service worker registration and 15 cached files – **PASS** (WebKit). Installing on Android / iPhone home screen – **NOT TESTED**. Sound/music: runs without errors – **PASS**; audible quality – **NOT TESTED** (headless has no speakers). Browser console errors: **0** in all WebKit runs; Chrome/Safari – **NOT TESTED**. Missing files: all 18 referenced files served – **PASS**.
