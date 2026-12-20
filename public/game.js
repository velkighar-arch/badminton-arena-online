'use strict';
(function (exports) {
// Authoritative badminton simulation. Team 0 plays on +z, team 1 on -z. Net at z=0.
const FAST = typeof process !== 'undefined' && !!process.env && process.env.FAST_TEST === '1';   // test-only switch: first point wins the match
const K = .16, cl = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => Math.round(v * 100) / 100;
const SH = { smash: [3.3, 0], clear: [5.9, .78], drop: [1.5, .5], lift: [5.9, 1], net: [.9, .6], sv_s: [2.7, .8], sv_m: [4.4, .95], sv_l: [5.7, 1] };
const SHOTS = ['smash', 'clear', 'drop', 'lift', 'net'];
function rng(y0, sp, a) { let x = 0, y = y0, vx = sp * Math.cos(a), vy = sp * Math.sin(a); for (let t = 0; t < 7 && y > 0; t += .02) { const v = Math.hypot(vx, vy), k = K * v; vx -= k * vx * .02; vy -= (9.8 + k * vy) * .02; x += vx * .02; y += vy * .02 } return x }
function solve(y0, D, a) { let lo = 3, hi = 70; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; rng(y0, m, a) < D ? lo = m : hi = m } return (lo + hi) / 2 }

function hAt(y0, sp, a, dist) { let x = 0, y = y0, vx = sp * Math.cos(a), vy = sp * Math.sin(a); for (let t = 0; t < 4 && y > 0; t += .01) { const v = Math.hypot(vx, vy), k = K * v; vx -= k * vx * .01; vy -= (9.8 + k * vy) * .01; x += vx * .01; y += vy * .01; if (x >= dist) return y } return -1 }
// Smash: fixed fast launch speed, find the angle that lands at the target depth AND clears the net by >=13 cm; deeper targets are tried until it does.
function smashAim(sh, s, tx, y0) {
  if (y0 < 1.9) return null; const V = 50, zN = Math.abs(sh.z);
  for (const d of [3.3, 4.1, 4.9, 5.7, 6.3]) {
    const dx = tx - sh.x, dz = -s * d - sh.z, D = Math.hypot(dx, dz), dNet = zN * D / Math.max(Math.abs(dz), .1); let lo = -1.1, hi = .3;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; rng(y0, V, m) < D ? lo = m : hi = m }
    const a = (lo + hi) / 2; if (zN < .05 || hAt(y0, V, a, dNet) > 1.68) return { a, v: V, d };
  } return null;
}
class Match {
  constructor(n, emit) {
    this.n = n; this.emit = emit; this.dbl = n === 4; this.hw = this.dbl ? 3.05 : 2.59; this.sl = this.dbl ? 5.94 : 6.7;
    this.P = []; for (let i = 0; i < n; i++) { const t = i < n / 2 ? 0 : 1; this.P.push({ t, s: t ? -1 : 1, x: 0, z: t ? -5 : 5, y: 0, vy: 0, st: 100, ex: 0, sw: 0, ph: 0, cd: 0, mx: 0, mz: 0, dash: 0, name: '' }) }
    this.sh = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, live: false, last: -1, lastP: -1, sv: false, sx: 1 };
    this.sc = [0, 0]; this.g = [0, 0]; this.gno = 1; this.srv = Math.random() < .5 ? 0 : 1; this.mt = 0; this.tm = 0; this.gw = -1;
    this.phase = 'lobby'; this.paused = false; this.cd = 3; this.svI = 0; this.rcI = 0;
    this.right = this.dbl ? [[0, 1], [2, 3]] : null;   // doubles: [player in right court, player in left court] per team
  }
  mem(t) { return this.P.map((p, i) => i).filter(i => this.P[i].t === t) }
  start() { this.phase = 'count'; this.cd = 3 }
  startServe() {
    const t = this.srv, par = this.sc[t] % 2, s = t ? -1 : 1, xs = (par ? -1 : 1) * s * 1.5;   // even score = right service court
    let svI, rcI, svP = -1, rcP = -1;
    if (this.dbl) { svI = this.right[t][par]; svP = this.right[t][1 - par]; rcI = this.right[1 - t][par]; rcP = this.right[1 - t][1 - par] }
    else { svI = this.mem(t)[0]; rcI = this.mem(1 - t)[0] }
    const put = (i, x, z) => { this.P[i].x = x; this.P[i].z = z };
    this.P.forEach(p => { p.y = 0; p.vy = 0; p.mx = p.mz = 0; p.dash = 0 });
    put(svI, xs, s * 2.6); put(rcI, -xs, -s * 4);                       // receiver stands in the diagonal court
    if (this.dbl) { put(svP, -xs, s * 5); put(rcP, xs, -s * 5) }
    Object.assign(this.sh, { x: xs, y: 1, z: s * 2.1, vx: 0, vy: 0, vz: 0, live: false, sv: false, sx: xs, last: -1, lastP: -1 });
    this.svI = svI; this.rcI = rcI; this.phase = 'serve'; this.emit('toast', { k: 'serve', t });
  }
  hit(i, t, err, aim) {
    const p = this.P[i], sh = this.sh, s = p.s, y0 = sh.y, sv = t.startsWith('sv'); let d = SH[t][0], a = SH[t][1]; const j = err * err * 1.3;
    const tx = cl((sv ? -sh.sx * 1.4 : aim) + (Math.random() - .5) * 2 * j, -2.5, 2.5); let sp = 0;
    if (t === 'smash') { const r = smashAim(sh, s, tx, y0); if (r) { d = r.d; a = r.a; sp = r.v * (1 + (Math.random() - .5) * j * .1) } else { t = 'clear'; d = SH.clear[0]; a = SH.clear[1] } }   // contact too low/far for a smash -> clear
    d = Math.max(.5, d + (Math.random() - .5) * 2 * j * (sp ? .3 : 1));
    const dx = tx - sh.x, dz = -s * d - sh.z, D = Math.hypot(dx, dz); if (!sp) sp = solve(y0, D, a); const c = Math.cos(a);
    sh.vx = dx / D * c * sp; sh.vy = Math.sin(a) * sp; sh.vz = dz / D * c * sp;
    sh.last = p.t; sh.lastP = i; sh.sv = sv; sh.live = true; this.phase = 'rally'; p.sw = .3; this.emit('hit', { i, t });
  }
  act(i, k, ax) {
    const p = this.P[i], sh = this.sh; if (!p || this.paused || typeof k !== 'string') return;
    if (k === 'jump') { if (p.y === 0 && this.phase !== 'over') p.vy = 4.2; return }
    if (!SHOTS.includes(k)) return;
    if (this.phase === 'serve') { if (i !== this.svI) return; this.hit(i, { smash: 'sv_m', clear: 'sv_l', lift: 'sv_l', drop: 'sv_s', net: 'sv_s' }[k], .2, 0); return }
    if (this.phase !== 'rally' || p.cd > 0) return; p.cd = .35; p.sw = .3;
    if (sh.sv && p.t !== sh.last && i !== this.rcI) return;               // only the diagonal receiver may return a serve
    const d = Math.hypot(sh.x - p.x, sh.z - (p.z - p.s * .3));
    if (d < 1.7 && sh.y > .15 && sh.y < 2.7 + p.y && sh.last !== p.t) this.hit(i, k, d / 1.7, ax == null || !isFinite(ax) ? (Math.random() - .5) * 3 : cl(+ax, -2.5, 2.5));
  }
  won(w) { const a = this.sc[w], b = this.sc[1 - w]; if (FAST) return a >= 1; return a >= 30 || (a >= 21 && a - b >= 2) }
  point(w, msg) {
    if (this.phase === 'point') return; this.phase = 'point'; this.sh.live = false; this.sc[w]++;
    if (this.dbl && w === this.srv) this.right[w] = [this.right[w][1], this.right[w][0]];   // serving side won: partners swap courts, same server continues
    this.srv = w; this.tm = 1.8; this.gw = this.won(w) ? w : -1;
    this.emit('toast', { k: 'pt', w, m: msg });
  }
  land() {
    const sh = this.sh, side = sh.z > 0 ? 0 : 1; let inB = Math.abs(sh.x) <= this.hw + .01 && Math.abs(sh.z) <= 6.71;
    if (sh.sv) inB = inB && Math.abs(sh.z) >= 1.98 && Math.abs(sh.z) <= this.sl + .01 && sh.x * sh.sx < 0;
    const ok = inB && side !== sh.last; sh.vx = sh.vy = sh.vz = 0; sh.y = .03;
    this.point(ok ? sh.last : 1 - sh.last, ok ? 'Winner' : inB ? 'Fault' : 'Out');
  }
  flight(dt) {
    const sh = this.sh, k = K * Math.hypot(sh.vx, sh.vy, sh.vz), pz = sh.z;
    sh.vx -= k * sh.vx * dt; sh.vy -= (9.8 + k * sh.vy) * dt; sh.vz -= k * sh.vz * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt;
    if (pz * sh.z < 0 && sh.y < 1.54) { sh.vx *= .05; sh.vz *= .05; sh.vy = -1; this.point(1 - sh.last, 'Net'); return }
    if (sh.y <= .03) this.land();
  }
  next() {
    if (this.gw >= 0) { this.g[this.gw]++; if (this.g[this.gw] === (FAST ? 1 : 2)) { this.phase = 'over'; this.emit('over', { win: this.gw, g: this.g }); return } this.sc = [0, 0]; this.gno++; this.srv = this.gw; this.gw = -1; if (this.dbl) this.right = [[0, 1], [2, 3]] }
    this.startServe();
  }
  tick(dt) {
    if (this.paused) return; const P = this.P, sh = this.sh;
    if (this.phase === 'count') { this.cd -= dt; if (this.cd <= 0) this.startServe(); return }
    if (this.phase === 'over' || this.phase === 'lobby') return; this.mt += dt;
    for (const p of P) {
      p.cd -= dt; p.sw = Math.max(0, p.sw - dt);
      let mx = cl(p.mx, -1, 1), mz = cl(p.mz, -1, 1); const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m }
      const d = p.dash && p.st > 0 && !p.ex && m > .1; p.st = cl(p.st + (d ? -35 : 16) * dt, 0, 100); if (p.st <= 0) p.ex = 1; if (p.ex && p.st > 25) p.ex = 0;
      if (this.phase === 'rally' || this.phase === 'point') { const sp = d ? 6.6 : 4.3; p.x = cl(p.x + mx * sp * dt, -3.6, 3.6); p.z = cl(p.z + mz * sp * dt, p.s > 0 ? .6 : -7.4, p.s > 0 ? 7.4 : -.6); p.ph += Math.hypot(mx, mz) * sp * dt * 2.2 }
      if (p.y > 0 || p.vy > 0) { p.vy -= 14 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0 } }
    }
    if (sh.live) for (let i = 0; i < 2 && sh.live; i++) this.flight(dt / 2);
    if (this.phase === 'point') { this.tm -= dt; if (sh.y > .03) { sh.vy -= 9.8 * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt; if (sh.y < .03) sh.y = .03 } if (this.tm <= 0) this.next() }
  }
  static predict(sh, h) {   // where will the shuttle be when it falls to height h ? (used by the training AI)
    let x = sh.x, y = sh.y, z = sh.z, vx = sh.vx, vy = sh.vy, vz = sh.vz; for (let n = 0; n < 500 && y > h; n++) { const k = K * Math.hypot(vx, vy, vz), dt = .02; vx -= k * vx * dt; vy -= (9.8 + k * vy) * dt; vz -= k * vz * dt; x += vx * dt; y += vy * dt; z += vz * dt } return { x, y, z };
  }
  snapshot() {
    const sh = this.sh;
    return { ph: this.phase, p: this.P.map(p => [r2(p.x), r2(p.z), r2(p.y), r2(p.sw), r2(p.ph)]), st: this.P.map(p => Math.round(p.st)), ex: this.P.map(p => p.ex),
      sh: [r2(sh.x), r2(sh.y), r2(sh.z), r2(sh.vx), r2(sh.vy), r2(sh.vz), sh.live ? 1 : 0], sc: this.sc, g: this.g, gno: this.gno, mt: Math.floor(this.mt), srv: this.srv };
  }
}
exports.Match = Match;
})(typeof module !== 'undefined' ? module.exports : (window.BadmintonNS = {}));
if (typeof window !== 'undefined') window.BadmintonMatch = window.BadmintonNS.Match;
