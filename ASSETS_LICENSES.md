# Assets and licences

| File | What it is | Source | Licence / restriction |
|---|---|---|---|
| `public/assets/male.glb` | Rigged athlete: Microsoft Rocketbox `Sports_Male_04`, re-skinned (teal jersey, fairer skin, white socks added), Mixamo-named bones, embedded Idle/Walk/Run/Win clips | https://github.com/microsoft/Microsoft-Rocketbox | MIT (Microsoft Rocketbox licence) - redistribution allowed with licence notice |
| `public/assets/female.glb` | Rigged athlete: Microsoft Rocketbox `Sports_Female_02`, modified (shorts, socks, fairer skin), Mixamo-named bones, embedded Idle/Walk/Run/Win clips | same | same |
| `public/assets/creator.jpg` | Creator portrait (256 px crop) | Supplied by the project owner | Owner's own photo, used with owner's consent |
| `public/icons/*.png` | PWA icons | Generated for this project (Pillow script) | Project-owned |
| Sound effects + music | Generated at runtime with the Web Audio API (no audio files) | Code in `index.html` | Project-owned, no third-party samples |
| `public/vendor/three.min.js`, `GLTFLoader.js`, `SkeletonUtils.js` | three.js r128 | npm `three@0.128.0` | MIT |
| `socket.io`, `express` | server libraries | npm | MIT |

Animation clips: Idle / Walk / Run come from the Soldier file, the victory dance from Michelle (Mixamo mocap). All strokes (smash, clear, drop, lift, net, serve, backhand), the jump tuck, landing crouch and the defeat pose are procedural (two-bone IK) – not motion capture.

Rocketbox: Copyright (c) Microsoft Corporation, MIT License. Clips were retargeted from the earlier Mixamo-based files by tools run once at build time.
