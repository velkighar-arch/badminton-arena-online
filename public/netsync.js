/* Badminton Arena - online smoothing (client only; the server stays authoritative).
   SnapBuf   : buffers server snapshots and renders remote players + shuttle slightly in the past (interpolation, no jitter / teleporting).
   Predictor : own player moves instantly from local input; the small difference to the server position is blended away (no rubber-band). */
(function (root) {
  'use strict';
  const lerp = (a, b, f) => a + (b - a) * f, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const TELE = 1.3;        // players move <= 6.6 m/s -> 0.22 m per 33 ms snapshot; more than this = reset/teleport (serve positions)
  const SH_TELE = 3.2;     // shuttle (up to ~50 m/s = 1.7 m per snapshot): larger jump = serve reset or hit-lag spike

  class SnapBuf {
    constructor() { this.reset() }
    reset() { this.a = []; this.off = null; this.jit = 0; this.meta = { sc: [0, 0], g: [0, 0], gno: 1, mt: 0, srv: 0 }; this.delay = .08; this.count = 0 }
    // d: raw 's' message from the server, now: local performance.now() in ms. Returns the merged snapshot (or null if stale/out of order).
    push(d, now) {
      if (!d || typeof d.t !== 'number' || !d.p || !d.sh) return null;
      const A = this.a, L = A.length ? A[A.length - 1] : null;
      if (L && d.t <= L.t) return null;                                   // late / duplicate packet
      if (d.sc) this.meta.sc = d.sc; if (d.g) this.meta.g = d.g; if (d.gno != null) this.meta.gno = d.gno; if (d.mt != null) this.meta.mt = d.mt; if (d.srv != null) this.meta.srv = d.srv;
      const M = this.meta, q = d.q || [];
      const s = { t: d.t, at: now, ph: d.ph || 'rally', p: d.p, sh: d.sh, st: q.map(v => v >> 1), ex: q.map(v => v & 1), sc: M.sc, g: M.g, gno: M.gno, mt: M.mt, srv: M.srv };
      const o = now - d.t;                                                // = clock offset + one-way delay; the minimum is the best estimate of the offset
      if (this.off === null || o < this.off) this.off = o; else this.off += (o - this.off) * .01;
      if (L) { const dev = Math.abs((now - L.at) - (d.t - L.t)); this.jit += (dev - this.jit) * .1 }
      A.push(s); if (A.length > 14) A.shift(); this.count++;
      this.delay = cl(.07 + this.jit * .0025, .07, .16);                  // 70 ms on a clean link, up to 160 ms on a very jittery one
      return s;
    }
    get last() { return this.a.length ? this.a[this.a.length - 1] : null }
    // Interpolated state at local time `now`. Returns {pl:[[x,z,y,sw,ph]..], sh:[x,y,z,vx,vy,vz,live], s:<snapshot used for flags>}
    sample(now) {
      const A = this.a; if (!A.length) return null;
      const T = now - this.off - this.delay * 1000, n = A.length, F = A[0], L = A[n - 1];
      let a, b, f;
      if (T >= L.t) { a = n > 1 ? A[n - 2] : L; b = L; f = 1 + (T - L.t) / Math.max(1, b.t - a.t) }          // starved: extrapolate (capped below)
      else if (T <= F.t) { a = b = F; f = 0 }
      else { let i = n - 1; while (i > 0 && A[i - 1].t > T) i--; a = A[i - 1]; b = A[i]; f = (T - a.t) / Math.max(1, b.t - a.t) }
      const ex = f > 1, fe = ex ? Math.min(f, 1 + 120 / Math.max(1, b.t - a.t)) : f;                           // extrapolate at most 120 ms
      const pl = b.p.map((q, i) => {
        const p0 = a.p[i] || q, jump = Math.hypot(q[0] - p0[0], q[1] - p0[1]) > TELE;
        if (jump) return ex || f >= 1 ? q.slice() : p0.slice();                                                  // teleport: hold old spot, then appear at the new one
        return [lerp(p0[0], q[0], fe), lerp(p0[1], q[1], fe), lerp(p0[2], q[2], cl(f, 0, 1)), a.p[i] ? a.p[i][3] : q[3], lerp(p0[4], q[4], cl(f, 0, 1))];
      });
      const s0 = a.sh, s1 = b.sh, h = Math.max(.001, (b.t - a.t) / 1000), d = Math.hypot(s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]);
      let sh;
      if (!(s0[6] && s1[6]) || d > SH_TELE || a.ph !== b.ph) sh = (f >= 1 || a === b) ? s1.slice() : s0.slice();        // serve reset / point end: step, never slide
      else if (ex) { const k = (fe - 1) * h; sh = [s1[0] + s1[3] * k, Math.max(.03, s1[1] + s1[4] * k), s1[2] + s1[5] * k, s1[3], s1[4], s1[5], 1] }
      else {                                                                                                     // cubic Hermite through positions + velocities
        const f2 = f * f, f3 = f2 * f, h00 = 2 * f3 - 3 * f2 + 1, h10 = f3 - 2 * f2 + f, h01 = -2 * f3 + 3 * f2, h11 = f3 - f2;
        sh = [0, 1, 2].map(i => h00 * s0[i] + h10 * h * s0[i + 3] + h01 * s1[i] + h11 * h * s1[i + 3]); sh[1] = Math.max(.03, sh[1]);
        sh.push(lerp(s0[3], s1[3], f), lerp(s0[4], s1[4], f), lerp(s0[5], s1[5], f), 1);
      }
      return { pl, sh, s: L };
    }
  }

  class Predictor {
    constructor() { this.rtts = []; this.reset(0, 0) }
    reset(x, z) { this.x = x; this.z = z; this.ox = 0; this.oz = 0; this.tx = 0; this.tz = 0; this.h = []; this.active = false }
    get rtt() { return this.rtts.length ? Math.min.apply(null, this.rtts) : 100 }       // ms; the minimum of the last few pings ~ the path latency without queueing
    pushRtt(ms) { if (ms > 0 && ms < 3000) { this.rtts.push(ms); if (this.rtts.length > 6) this.rtts.shift() } }
    // advance the raw (uncorrected) prediction by one frame of input
    step(now, dt, mx, mz, sp) {
      this.x = cl(this.x + mx * sp * dt, -3.6, 3.6); this.z = cl(this.z + mz * sp * dt, .6, 7.4);
      this.h.push([now, this.x, this.z]); while (this.h.length > 2 && now - this.h[0][0] > 1500) this.h.shift();
    }
    posAt(t) {
      const H = this.h; if (!H.length) return [this.x, this.z]; if (t <= H[0][0]) return [H[0][1], H[0][2]];
      for (let i = H.length - 1; i > 0; i--) if (H[i - 1][0] <= t) { const a = H[i - 1], b = H[i], f = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 1; return [lerp(a[1], b[1], f), lerp(a[2], b[2], f)] }
      const e = H[H.length - 1]; return [e[1], e[2]];
    }
    // sx,sz: server position of this player (client frame) in snapshot generated at server time ts. off = SnapBuf.off. Returns the error magnitude.
    reconcile(sx, sz, ts, off) {
      const t = ts + off - this.rtt, p = this.posAt(t), ex = sx - p[0], ez = sz - p[1], e = Math.hypot(ex, ez);
      if (e > 1.2) { this.x = sx; this.z = sz; this.h = []; this.ox = this.oz = this.tx = this.tz = 0; return e }                          // big divergence (reset, wall): trust the server
      this.tx = ex; this.tz = ez; return e;
    }
    // visible position = raw prediction + smoothly decaying correction
    vis(dt) {
      const k = Math.min(1, dt * 9); this.ox += ((this.tx || 0) - this.ox) * k; this.oz += ((this.tz || 0) - this.oz) * k;
      return [cl(this.x + this.ox, -3.6, 3.6), cl(this.z + this.oz, .6, 7.4)];
    }
  }

  const API = { SnapBuf, Predictor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.NetSync = API;
})(typeof window !== 'undefined' ? window : this);
