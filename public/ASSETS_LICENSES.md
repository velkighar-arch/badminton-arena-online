# Assets and licences

| File | What it is | Source | Licence / restriction |
|---|---|---|---|
| `public/assets/male.glb` | Stylised low-poly badminton player (jersey, shorts, shoes), Mixamo-named skeleton + Idle / Walk / Run / SambaDance clips, ~250 KB | Generated for this project (three.js geometry exported with GLTFExporter) | Project-owned, no third-party content |
| `public/assets/female.glb` | Same style with ponytail and narrower build, ~260 KB | Generated for this project | Project-owned |
| `public/assets/creator.jpg` | Creator portrait (256 px crop) | Supplied by the project owner | Owner's own photo, used with owner's consent |
| `public/icons/*.png` | PWA icons | Generated for this project (Pillow script) | Project-owned |
| Sound effects + music | Generated at runtime with the Web Audio API (no audio files) | Code in `index.html` | Project-owned, no third-party samples |
| `public/vendor/three.min.js`, `GLTFLoader.js`, `SkeletonUtils.js` | three.js r128 | npm `three@0.128.0` | MIT |
| `socket.io`, `express` | server libraries | npm | MIT |

Animation clips: Idle / Walk / Run / SambaDance are simple procedural clips stored in the two GLB files. All strokes (smash, clear, drop, lift, net, serve, backhand), the jump tuck, landing crouch and the defeat pose are procedural (two-bone IK) – not motion capture.

The jersey (material `shirt`) is tinted per player at runtime by `chars.js`.
