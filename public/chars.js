/* Badminton Arena - rigged GLB character system (Mixamo-rig compatible skeletons).
   Locomotion/victory/defeat = real mocap clips via AnimationMixer (weight cross-fades).
   Racket strokes, jump tuck and landing crouch = procedural (two-bone IK) on top of the clips. */
(function () {
  'use strict';
  const T = THREE, CH = window.CH = { ready: false, assets: {}, clips: {}, TINTS: [0xe63946, 0xff9f43, 0x4f8cff, 0x3ddc84, 0xffd23f, 0xb06cff, 0xf472b6, 0x2ee6d0] };
  const V = (x, y, z) => new T.Vector3(x, y, z), S_ = V(), E_ = V(), W_ = V(), D_ = V(), P_ = V(), E2 = V(), T2 = V(), Tg = V(), V1 = V(), V2 = V();
  const Q1 = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion(), M1 = new T.Matrix4();
  const ez = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- loading ----------
  CH.load = function (base, done) {
    const L = new T.GLTFLoader(), urls = { m: 'male.glb', f: 'female.glb' }, keys = Object.keys(urls); let n = 0, failed = false;
    const ok = k => g => { CH.assets[k] = g; if (++n === keys.length && !failed) { try { prep(); CH.ready = true; done && done(true) } catch (e) { console.error('CH.prep', e); done && done(false) } } };
    const bad = e => { if (!failed) { failed = true; console.error('CH.load', e); done && done(false) } };
    keys.forEach(k => {
      if (window.CH_INLINE && CH_INLINE[k]) { const b = atob(CH_INLINE[k]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); L.parse(u.buffer, '', ok(k), bad) }   // inline (single-file preview)
      else L.load(base + urls[k], ok(k), undefined, bad);
    });
  };
  const find = (g, n) => g.animations.find(c => c.name.toLowerCase() === n.toLowerCase());
  const bonesOf = m => { const B = {}; m.traverse(o => { if (o.isBone || /^mixamorig/.test(o.name)) B[o.name.replace(/^mixamorig:?/, '')] = o }); return B };
  const nodesOf = r => { const m = {}, list = []; r.traverse(o => { if (/^mixamorig/.test(o.name)) { m[o.name.replace(/^mixamorig:?/, '')] = o; list.push(o) } }); return { m, list } };
  // Re-target a clip between skeletons whose rest orientation/units differ: world-space delta from rest, re-expressed in the target hierarchy.
  function bake(srcScene, srcClip, dstScene) {
    const s = T.SkeletonUtils.clone(srcScene), d = T.SkeletonUtils.clone(dstScene), SN = nodesOf(s), DN = nodesOf(d); s.updateMatrixWorld(true); d.updateMatrixWorld(true);
    const rS = {}, rD = {}, aD = {}, q = new T.Quaternion(), pq = new T.Quaternion(), dl = new T.Quaternion();
    for (const n in SN.m) rS[n] = SN.m[n].getWorldQuaternion(new T.Quaternion()); for (const n in DN.m) rD[n] = DN.m[n].getWorldQuaternion(new T.Quaternion());
    const ref = srcClip.tracks.find(t => /Hips\.quaternion$/.test(t.name)) || srcClip.tracks[0], times = Array.from(ref.times), vals = {}; DN.list.forEach(o => vals[o.name] = []);
    const mx = new T.AnimationMixer(s), a = mx.clipAction(srcClip); a.play();
    times.forEach(t => {
      a.time = Math.min(t, srcClip.duration - 1e-4); mx.update(0); s.updateMatrixWorld(true);
      DN.list.forEach(o => {
        const nm = o.name.replace(/^mixamorig:?/, ''), sn = SN.m[nm], w = new T.Quaternion();
        if (sn) { sn.getWorldQuaternion(q); dl.copy(q).multiply(rS[nm].clone().invert()); w.copy(dl).multiply(rD[nm]) } else w.copy(rD[nm]);
        aD[nm] = w; const par = o.parent && /^mixamorig/.test(o.parent.name) ? aD[o.parent.name.replace(/^mixamorig:?/, '')] : o.parent.getWorldQuaternion(pq).clone();
        const l = par.clone().invert().multiply(w); vals[o.name].push(l.x, l.y, l.z, l.w);
      });
    });
    return new T.AnimationClip(srcClip.name, srcClip.duration, DN.list.map(o => new T.QuaternionKeyframeTrack(o.name + '.quaternion', times, vals[o.name])));
  }
  function prep() {
    const m = CH.assets.m, f = CH.assets.f, need = (c, n) => { if (!c) throw new Error('missing clip ' + n); return c };
    const mi = need(find(m, 'Idle'), 'Idle'), mw = need(find(m, 'Walk'), 'Walk'), mr = need(find(m, 'Run'), 'Run'), fs = need(find(f, 'SambaDance'), 'Samba');
    CH.bank = {
      m: { idle: mi, walk: mw, run: mr, win: find(m, 'SambaDance') || bake(f.scene, fs, m.scene), lose: mi },
      f: { idle: find(f, 'Idle') || bake(m.scene, mi, f.scene), walk: find(f, 'Walk') || bake(m.scene, mw, f.scene), run: find(f, 'Run') || bake(m.scene, mr, f.scene), win: fs, lose: null }
    };
  }
  // ---------- props ----------
  function racketMesh(col) {
    const g = new T.Group(), M = c => new T.MeshLambertMaterial({ color: c }), add = (geo, c, y) => { const o = new T.Mesh(geo, M(c)); o.position.y = y; o.castShadow = true; g.add(o); return o };
    add(new T.CylinderGeometry(.0135, .0135, .19, 10), 0x1b1b1b, 0);                       // grip
    add(new T.CylinderGeometry(.0075, .0075, .03, 10), 0xd02a2a, -.095);                   // butt cap
    add(new T.CylinderGeometry(.0045, .0045, .24, 8), 0xb9bcc2, .215);                     // shaft
    const fr = add(new T.TorusGeometry(.115, .0065, 8, 32), col || 0xcf2323, .48); fr.scale.y = 1.25;  // frame
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1;
    for (let i = 4; i < 64; i += 7) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(64, i); x.stroke() }
    const st = new T.Mesh(new T.CircleGeometry(.112, 28), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, side: T.DoubleSide, depthWrite: false })); st.position.y = .48; st.scale.y = 1.25; g.add(st);
    return g;
  }
  function decal(name, num, col) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 300; const x = c.getContext('2d'), hex = '#' + col.toString(16).padStart(6, '0');
    x.fillStyle = hex; x.beginPath(); x.moveTo(24, 8); x.lineTo(232, 8); x.quadraticCurveTo(250, 8, 250, 28); x.lineTo(250, 272); x.quadraticCurveTo(250, 292, 230, 292); x.lineTo(26, 292); x.quadraticCurveTo(6, 292, 6, 272); x.lineTo(6, 28); x.quadraticCurveTo(6, 8, 24, 8); x.fill();
    x.lineWidth = 6; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke();
    x.textAlign = 'center'; x.lineJoin = 'round'; x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,0,0,.65)';
    x.font = 'bold 34px sans-serif'; x.lineWidth = 5; const nm = String(name || '').toUpperCase().slice(0, 11); x.strokeText(nm, 128, 56); x.fillText(nm, 128, 56);
    x.font = 'bold 170px sans-serif'; x.lineWidth = 10; const n = String(num); x.strokeText(n, 128, 240); x.fillText(n, 128, 240);
    return new T.Mesh(new T.PlaneGeometry(.30, .35), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, side: T.DoubleSide, depthWrite: false }));
  }

  // ---------- IK ----------
  function rot(b, from, to) {
    Q1.setFromUnitVectors(from, to); b.getWorldQuaternion(Q2); Q2.premultiply(Q1); b.parent.getWorldQuaternion(Q3); b.quaternion.copy(Q3.invert().multiply(Q2)); b.updateMatrixWorld(true);
  }
  function ik2(up, lo, en, tg, pole, w) {
    S_.setFromMatrixPosition(up.matrixWorld); E_.setFromMatrixPosition(lo.matrixWorld); W_.setFromMatrixPosition(en.matrixWorld);
    const l1 = S_.distanceTo(E_), l2 = E_.distanceTo(W_); Tg.copy(W_).lerp(tg, w); D_.subVectors(Tg, S_);
    let d = cl(D_.length(), Math.abs(l1 - l2) + .01, l1 + l2 - .005); D_.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
    P_.copy(pole).addScaledVector(D_, -pole.dot(D_)); if (P_.lengthSq() < 1e-6) P_.set(0, -1, 0); P_.normalize();
    E2.copy(S_).addScaledVector(D_, a).addScaledVector(P_, h);
    rot(up, V1.subVectors(E_, S_).normalize(), V2.subVectors(E2, S_).normalize());
    E_.setFromMatrixPosition(lo.matrixWorld); W_.setFromMatrixPosition(en.matrixWorld); T2.copy(S_).addScaledVector(D_, d);
    rot(lo, V1.subVectors(W_, E_).normalize(), V2.subVectors(T2, E_).normalize());
  }

  // ---------- strokes: hand target (character space, metres for a 1.8 m body) + racket direction ----------
  const READY = { h: [-.30, 1.22, .38], r: [-.05, .75, .65] };
  const SHOT = {
    smash: { w: { h: [-.32, 1.78, -.28], r: [0, .45, -.9] }, i: { h: [-.22, 2.40, .22], r: [0, .95, .30] }, f: { h: [.18, 1.05, .58], r: [.2, -.55, .8] } },
    clear: { w: { h: [-.34, 1.62, -.30], r: [0, .35, -.93] }, i: { h: [-.26, 2.32, .10], r: [0, .97, .22] }, f: { h: [.10, 1.55, .52], r: [.1, .1, .99] } },
    drop: { w: { h: [-.34, 1.70, -.15], r: [0, .5, -.85] }, i: { h: [-.24, 2.15, .34], r: [0, .9, .42] }, f: { h: [-.12, 1.85, .56], r: [0, .5, .86] } },
    lift: { w: { h: [-.28, .55, .05], r: [0, -.5, -.85] }, i: { h: [-.24, .85, .55], r: [0, .35, .93] }, f: { h: [-.10, 1.50, .50], r: [0, .9, .4] } },
    net: { w: { h: [-.22, 1.32, .30], r: [0, .6, .6] }, i: { h: [-.18, 1.30, .78], r: [0, .5, .86] }, f: { h: [-.16, 1.30, .62], r: [0, .7, .7] } },
    serve: { w: { h: [-.25, .85, .15], r: [0, -.2, -.9] }, i: { h: [-.20, .95, .68], r: [0, .2, .97] }, f: { h: [-.10, 1.30, .70], r: [0, .6, .8] } }
  };
  const KT = [0, .22, .42, .75, 1], tmpH = V(), tmpR = V();
  function stroke(shot, s, back, outH, outR) {
    const o = SHOT[shot] || SHOT.clear, K = [READY, o.w, o.i, o.f, READY];
    let i = 0; while (i < 3 && s > KT[i + 1]) i++; const t = ez((s - KT[i]) / (KT[i + 1] - KT[i])), a = K[i], b = K[i + 1];
    outH.set(lerp(a.h[0], b.h[0], t), lerp(a.h[1], b.h[1], t), lerp(a.h[2], b.h[2], t)); outR.set(lerp(a.r[0], b.r[0], t), lerp(a.r[1], b.r[1], t), lerp(a.r[2], b.r[2], t));
    if (back) { outH.x = -outH.x * .8 + .06; outR.x = -outR.x }
  }

  // ---------- character ----------
  CH.make = function (look) {
    look = look || {}; const k = look.g === 'f' ? 'f' : 'm', A = CH.assets[k], H = k === 'f' ? 1.70 : 1.82, KS = H / 1.8;
    const model = T.SkeletonUtils.clone(A.scene), wrap = new T.Group(), g = new T.Group(); g.add(wrap); wrap.add(model);
    model.updateMatrixWorld(true); const B = bonesOf(model), wp = n => new T.Vector3().setFromMatrixPosition(B[n].matrixWorld), fy = Math.min(wp('LeftFoot').y, wp('RightFoot').y), hd = wp('Head'), hp = wp('Hips');
    const sc = H * .89 / (hd.y - fy), ank0 = .045 * H;                        // Head-bone to ankle spans ~89% of body height on Mixamo rigs
    model.scale.multiplyScalar(sc); model.position.set(-hp.x * sc, ank0 - fy * sc, -hp.z * sc);
    const shirtMat = new T.MeshStandardMaterial({ color: CH.TINTS[(look.c | 0) % 8], roughness: .85, metalness: 0 });   // per-player jersey colour
    model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; if (o.material && o.material.name === 'shirt') o.material = shirtMat } });
    const mx = new T.AnimationMixer(model), act = {}, W = {}, bank = Object.assign({}, CH.bank[k]); bank.lose = bank.lose || bank.idle;
    ['idle', 'walk', 'run', 'win'].forEach(n => { const a = mx.clipAction(bank[n]);   // each state needs its own distinct clip (clipAction() caches per clip)
      a.play(); a.enabled = true; a.setEffectiveWeight(0); act[n] = a; W[n] = 0 }); W.idle = 1; act.idle.setEffectiveWeight(1);
    const rk = racketMesh(CH.TINTS[(look.c | 0) % 8]); B.RightHand.add(rk);
    const dc = decal(look.name, look.n == null ? 7 : look.n, CH.TINTS[(look.c | 0) % 8]); dc.position.set(0, 1.27 * KS, -.112 * KS); dc.rotation.y = Math.PI; wrap.add(dc);
    const c = { g, wrap, model, B, ank0, baseY: model.position.y, shiftY: 0, mx, act, W, rk, v: 0, lx: null, lz: null, yaw: 0, hT: V(...READY.h), rT: V(...READY.r), lT: V(.30, 1.15, .3), swing: 0, shot: 'clear', back: false, air: 0, land: 0, legW: 0, prevAir: false, mood: null, force: null };
    c.u = (p, dt, shp) => update(c, p, dt, shp, KS); return c;
  };
  
  const FW = V(0, 0, 1), POLE_R = V(-.55, -.75, -.35), POLE_L = V(.55, -.75, -.35), POLE_UP = V(-.95, .2, -.2), POLE_LEG = V(0, .15, 1), LH_READY = [.30, 1.15, .30], LH_UP = [.28, 1.6, .25];
  const tgt = V(), pole = V(), dirv = V(), fv = V(), X_ = V(), Y_ = V(), Z_ = V(), tmp = V(), HQ = new T.Quaternion(), RQ = new T.Quaternion(), FL = V(), FR = V();

  function update(c, p, dt, shp, KS) {
    if (!(dt > 0)) dt = 1 / 60; const g = c.g, B = c.B, f = c.force || {};
    // --- speed + body yaw toward travel direction (character keeps facing the net when still)
    if (c.lx === null) { c.lx = p.x; c.lz = p.z }
    const dx = p.x - c.lx, dz = p.z - c.lz; c.lx = p.x; c.lz = p.z; const sp = Math.min(Math.hypot(dx, dz) / dt, 9); c.v += (sp - c.v) * Math.min(1, dt * 9);
    const fa = g.rotation.y, fwd = dx * Math.sin(fa) + dz * Math.cos(fa), side = dx * Math.cos(fa) - dz * Math.sin(fa), ang = Math.atan2(side, fwd);
    let yawT = 0, dirS = 1; if (c.v > 1) { if (Math.abs(ang) > 2.1) dirS = -1; else yawT = cl(ang, -1.25, 1.25) }
    c.yaw += (yawT - c.yaw) * Math.min(1, dt * 8); c.wrap.rotation.y = c.yaw;
    // --- air / landing
    const air = f.air != null ? !!f.air : p.y > .04; if (c.prevAir && !air) c.land = .3; c.prevAir = air; if (c.land > 0) c.land -= dt; if (f.land != null) c.land = f.land;
    // --- locomotion weights (cross-fade)
    let want = c.mood === 'win' ? 'win' : c.mood === 'lose' ? 'idle' : (air || c.land > 0 || c.v < .5) ? 'idle' : c.v < 3.4 ? 'walk' : 'run';
    if (f.anim) want = f.anim;
    for (const n in c.W) { const to = n === want ? 1 : 0, w = c.W[n] += (to - c.W[n]) * Math.min(1, dt * 9); const a = c.act[n]; a.enabled = w > .003; a.setEffectiveWeight(w) }
    if ((want === 'win' || want === 'lose') && c.lastWant !== want) c.act[want].time = 0; c.lastWant = want;
    c.act.walk.setEffectiveTimeScale(cl(c.v / 1.5, .6, 1.5) * dirS); c.act.run.setEffectiveTimeScale(cl(c.v / 4.4, .8, c.v > 5.4 ? 1.35 : 1.15) * dirS);
    c.model.position.y = c.baseY + c.shiftY; c.mx.update(dt); g.updateMatrixWorld(true);
    if (!air) { const fyW = Math.min(V1.setFromMatrixPosition(c.B.LeftFoot.matrixWorld).y, V2.setFromMatrixPosition(c.B.RightFoot.matrixWorld).y) - g.position.y;
      const want = cl(c.ank0 - (fyW - c.shiftY), -.22, .08); c.shiftY += (want - c.shiftY) * Math.min(1, dt * 18); c.model.position.y = c.baseY + c.shiftY; g.updateMatrixWorld(true) }
    // --- stroke phase
    let s = -1; if (f.s != null) { s = f.s; if (f.shot) c.shot = f.shot; c.back = !!f.back } else if (p.sw > 0) {
      if (!c.swing) { c.swing = 1; const sn = String(p.shot || 'clear'); c.shot = sn.startsWith('sv') ? 'serve' : (SHOT[sn] ? sn : 'clear'); const lat = shp ? (shp.x - p.x) * p.s : 0; c.back = lat < -.3 && c.shot !== 'smash' }
      s = 1 - p.sw / .3;
    } else c.swing = 0;
    const win = c.mood === 'win', sad = c.mood === 'lose';
    // --- crouch on landing (hips down, feet planted)
    const crouch = c.land > 0 ? Math.sin(Math.PI * c.land / .3) * .15 * KS : 0, haveLeg = B.RightUpLeg && B.LeftUpLeg;
    if (haveLeg && !win) {
      FL.setFromMatrixPosition(B.LeftFoot.matrixWorld); FR.setFromMatrixPosition(B.RightFoot.matrixWorld);
      if (crouch > 0) { c.model.position.y = c.baseY + c.shiftY - crouch; g.updateMatrixWorld(true) }
      const lw = c.legW += ((air || crouch > 0) ? 1 - c.legW : -c.legW) * Math.min(1, dt * 14);
      if (lw > .02) {
        if (air) { FR.copy(g.localToWorld(V(-.12 * KS, .30 * KS, .05 * KS))); FL.copy(g.localToWorld(V(.12 * KS, .22 * KS, -.14 * KS))) }
        dirv.copy(POLE_LEG).transformDirection(g.matrixWorld);
        ik2(B.RightUpLeg, B.RightLeg, B.RightFoot, FR, dirv, Math.min(1, lw * 1.2)); ik2(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, FL, dirv, Math.min(1, lw * 1.2));
      }
    }
    // --- racket arm + off-hand
    if (!win && B.RightArm && B.RightForeArm) {
      if (s >= 0) stroke(c.shot, s, c.back, tmpH, tmpR); else if (sad) { tmpH.set(-.26, .72, .12); tmpR.set(0, -1, .25) } else { tmpH.set(...READY.h); tmpR.set(...READY.r) }
      const k = Math.min(1, dt * (s >= 0 ? 34 : 14)); c.hT.lerp(tmpH, k); c.rT.lerp(tmpR, k);
      tgt.set(c.hT.x * KS, c.hT.y * KS, c.hT.z * KS); g.localToWorld(tgt);
      const up = cl((c.hT.y - 1.3) / 1, 0, 1); pole.copy(POLE_R).lerp(POLE_UP, up).transformDirection(g.matrixWorld);
      ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole, 1);
      const sw = s >= 0 ? Math.sin(Math.PI * s) : 0, lt = (sad ? [.25, .72, .1] : LH_READY).map((v, i) => lerp(v, LH_UP[i], c.shot === 'smash' || c.shot === 'clear' ? sw : 0));
      tgt.set(lt[0] * KS, lt[1] * KS, lt[2] * KS); g.localToWorld(tgt); pole.copy(POLE_L).transformDirection(g.matrixWorld); ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole, 1);
    }
    // --- racket orientation (child of the hand bone; world direction from the stroke table)
    const R = win ? V(.1, .9, .3) : c.rT; dirv.copy(R).normalize().transformDirection(g.matrixWorld); fv.copy(FW).transformDirection(g.matrixWorld);
    Y_.copy(dirv); Z_.copy(fv).addScaledVector(Y_, -fv.dot(Y_)); if (Z_.lengthSq() < 1e-4) Z_.set(1, 0, 0); Z_.normalize(); X_.crossVectors(Y_, Z_);
    M1.makeBasis(X_, Y_, Z_); RQ.setFromRotationMatrix(M1); B.RightHand.getWorldQuaternion(HQ); c.rk.quaternion.copy(HQ.invert().multiply(RQ));
    if (B.RightHandMiddle1) c.rk.position.copy(B.RightHandMiddle1.position); c.rk.scale.setScalar(1 / B.RightHand.matrixWorld.getMaxScaleOnAxis());
  }
})();
