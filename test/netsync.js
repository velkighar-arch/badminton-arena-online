// Unit tests for public/netsync.js: simulated 30 Hz snapshots with latency, jitter and loss -> what the player would see.
const { SnapBuf, Predictor } = require('../public/netsync.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;     // deterministic
const snapAt = (t, p, sh, ph = 'rally') => ({ t, ph, p, q: [200, 200], sh });

// Build a delivery schedule: server snapshots every 33 ms, arrival = t + owd + jitter (packets may reorder), optional loss
function schedule(gen, { dur = 4000, owd = 60, jit = 15, loss = 0 } = {}) {
  const ev = []; for (let t = 0; t <= dur; t += 33) { if (rnd() < loss) continue; ev.push({ at: t + owd + (rnd() * 2 - 1) * jit + 1000, d: gen(t) }) }   // +1000: arbitrary client/server clock offset
  return ev.sort((a, b) => a.at - b.at);
}
function render(ev, until, fn) {                                     // 60 fps render loop, calls fn(now, sample)
  const sb = new SnapBuf(); let i = 0, out = [];
  for (let now = 1000; now < until; now += 16.67) { while (i < ev.length && ev[i].at <= now) sb.push(ev[i++].d, ev[i - 1].at); const s = sb.sample(now); if (s) out.push(fn(now, s, sb)) }
  return out;
}

// 1. smooth remote player moving 4.3 m/s, 120 ms RTT, +-15 ms jitter
{
  const gen = t => snapAt(t, [[t / 1000 * 4.3, -3, 0, 0, 0], [0, 3, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]);
  const xs = render(schedule(gen), 5000, (now, s) => s.pl[0][0]);
  const steps = xs.slice(30).map((v, i, a) => i ? v - a[i - 1] : 0).slice(1), mean = steps.reduce((a, b) => a + b, 0) / steps.length;
  const dev = Math.sqrt(steps.reduce((a, b) => a + (b - mean) ** 2, 0) / steps.length);
  ok(Math.abs(mean - 4.3 / 60) < .004, 'remote player: average speed on screen = real speed (' + (mean * 60).toFixed(2) + ' m/s)');
  ok(dev < .008 && Math.min(...steps) > 0, 'remote player: per-frame step is steady, no stalls/backwards (std ' + (dev * 1000).toFixed(1) + ' mm)');
}
// 2. 20 % packet loss + 25 ms jitter: still no visible jumps
{
  const gen = t => snapAt(t, [[t / 1000 * 4.3, -3, 0, 0, 0], [0, 3, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]);
  const xs = render(schedule(gen, { loss: .2, jit: 25 }), 5000, (now, s) => s.pl[0][0]);
  const steps = xs.slice(40).map((v, i, a) => i ? v - a[i - 1] : 0).slice(1);
  ok(Math.max(...steps) < .16 && Math.min(...steps) > -0.01, '20 % loss + 25 ms jitter: largest frame step ' + (Math.max(...steps) * 100).toFixed(1) + ' cm (no teleport / no backwards)');
}
// 3. serve reset (players jump to new spots) must not slide across the court
{
  const gen = t => snapAt(t, [[t < 2000 ? 1 : -1.5, t < 2000 ? 5 : 2.6, 0, 0, 0], [0, -5, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0], t < 2000 ? 'rally' : 'serve');
  const xs = render(schedule(gen), 5000, (now, s) => s.pl[0][0]);
  ok(xs.every(v => Math.abs(v - 1) < 1e-9 || Math.abs(v + 1.5) < 1e-9), 'teleport (serve reset) is a clean step, never an in-between slide');
}
// 4. shuttle flight (parabola with exact velocities) reproduced with sub-3 cm error
{
  const g = 9.8, pos = t => { const u = t / 1000; return [0.5 * u, 2.5 + 6 * u - .5 * g * u * u, 8 - 12 * u] }, vel = t => { const u = t / 1000; return [.5, 6 - g * u, -12] };
  const gen = t => snapAt(t, [[0, 5, 0, 0, 0], [0, -5, 0, 0, 0]], [...pos(t), ...vel(t), 1]);
  let worst = 0; render(schedule(gen, { dur: 1000 }), 2000, (now, s, sb) => { const T = now - sb.off - sb.delay * 1000; if (T > 100 && T < 900) { const p = pos(T), h = s.sh; worst = Math.max(worst, Math.hypot(h[0] - p[0], h[1] - p[1], h[2] - p[2])) } });
  ok(worst < .03, 'shuttle: Hermite interpolation follows the true flight path (max error ' + (worst * 100).toFixed(1) + ' cm)');
}
// 5. starvation (no packets for 300 ms): extrapolate briefly, then hold - never run away
{
  const gen = t => snapAt(t, [[t / 1000 * 4, -3, 0, 0, 0], [0, 3, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]);
  const ev = schedule(gen, { dur: 1000, jit: 0 }), last = ev[ev.length - 1];
  const xs = render(ev, last.at + 600, (now, s) => s.pl[0][0]), end = xs[xs.length - 1], lastX = last.d.p[0][0];
  ok(end - lastX < 4 * .13 && end - lastX > -.01, 'packet starvation: extrapolation capped at ~120 ms (' + ((end - lastX) * 100).toFixed(0) + ' cm ahead of last snapshot)');
}
// 6. adaptive delay: clean link ~70 ms, jittery link larger
{
  const gen = t => snapAt(t, [[0, -3, 0, 0, 0], [0, 3, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]);
  const d1 = render(schedule(gen, { jit: 1 }), 4000, (n, s, sb) => sb.delay).pop(), d2 = render(schedule(gen, { jit: 40 }), 4000, (n, s, sb) => sb.delay).pop();
  ok(d1 <= .08 && d2 > d1 && d2 <= .16, 'interpolation delay adapts to jitter (clean ' + (d1 * 1000).toFixed(0) + ' ms, jittery ' + (d2 * 1000).toFixed(0) + ' ms)');
}
// 7. old/duplicate packets are ignored
{
  const sb = new SnapBuf(); sb.push(snapAt(100, [[0, 0, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]), 200); const r = sb.push(snapAt(90, [[5, 5, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]), 210);
  ok(r === null && sb.last.t === 100, 'late/out-of-order snapshot ignored');
}
// 8. own-player prediction: 100 ms RTT, hold right 0.5 s .. 1.1 s, then stop. The server applies the input one-way-delay later.
{
  const owd = 50, sp = 4.3, pr = new Predictor(), sb = new SnapBuf(), inp = t => (t >= 500 && t < 1100) ? 1 : 0, events = [];   // 0.6 s x 4.3 m/s = 2.6 m (stays inside the +-3.6 m wall)
  const sent = []; let sx = 0, srvIn = 0, ii = 0, snapNext = 0, prev = null, backwards = 0, maxCorr = 0, finalErr = 0;
  for (let t = 0; t < 3000; t += 1000 / 60) sent.push([t + owd, inp(t)]);          // [arrival time at the server, input]
  pr.reset(0, 5); pr.active = true; for (let k = 0; k < 6; k++) pr.pushRtt(2 * owd);
  for (let tick = 0; tick * 1000 / 60 < 3000; tick++) {
    const t = tick * 1000 / 60, now = t + 5000;                                     // client clock = server clock + 5000
    while (ii < sent.length && sent[ii][0] <= t) srvIn = sent[ii++][1];
    sx += srvIn * sp / 60;
    if (t >= snapNext) { events.push({ at: now + owd, d: snapAt(Math.round(t), [[sx, 5, 0, 0, 0], [0, -5, 0, 0, 0]], [0, 1, 0, 0, 0, 0, 0]) }); snapNext += 33 }
    while (events.length && events[0].at <= now) { const e = events.shift(), s = sb.push(e.d, e.at); if (s) pr.reconcile(s.p[0][0], s.p[0][1], s.t, sb.off) }
    pr.step(now, 1 / 60, inp(t), 0, sp); const v = pr.vis(1 / 60);
    if (t > 700 && t < 1000) { if (prev !== null && v[0] - prev < 0) backwards++; maxCorr = Math.max(maxCorr, Math.abs(v[0] - pr.x)) }
    prev = v[0]; if (t > 2700) finalErr = Math.max(finalErr, Math.abs(v[0] - sx));
  }
  ok(backwards === 0, 'own player: never snaps backwards while running (rubber-band free)');
  ok(maxCorr < .10, 'own player: correction while running stays small (' + (maxCorr * 100).toFixed(1) + ' cm)');
  ok(finalErr < .03, 'own player: converges to the server position after stopping (error ' + (finalErr * 100).toFixed(2) + ' cm)');
  const p2 = new Predictor(); p2.reset(0, 5); p2.pushRtt(100); p2.step(1000, .016, 1, 0, 4.3); const big = p2.reconcile(3, 5, 900, 100);
  ok(big > 1.2 && Math.abs(p2.x - 3) < 1e-9, 'own player: large divergence (serve reset / wall) is corrected instantly by the server');
}
console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED'); process.exit(fails ? 1 : 0);
