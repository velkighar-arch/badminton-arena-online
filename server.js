'use strict';
const express = require('express'), http = require('http'), path = require('path'), crypto = require('crypto'), { performance } = require('perf_hooks'), { Server } = require('socket.io'), { Match } = require('./game');
const app = express(); app.get('/health', (q, r) => r.send('ok')); app.get('/game.js', (q, r) => r.sendFile(path.join(__dirname, 'game.js')));   // same engine runs in the browser for Training vs AI
app.get('/manifest.webmanifest', (q, r) => r.type('application/manifest+json').sendFile(path.join(__dirname, 'public', 'manifest.webmanifest')));
app.get('/sw.js', (q, r) => r.set('Cache-Control', 'no-cache').type('application/javascript').sendFile(path.join(__dirname, 'public', 'sw.js')));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
const srv = http.createServer(app), io = new Server(srv, { pingInterval: 4000, pingTimeout: 8000, maxHttpBufferSize: 1e4, perMessageDeflate: false });
const CHAT_MAX = 80;
const rooms = new Map(), sess = new Map(), Q = { 1: [], 2: [] }, RESUME_MS = +process.env.RESUME_MS || 30000;
const clean = s => String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14);
const mkCode = () => { let c; do { c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('') } while (rooms.has(c)); return c };
const sk = ss => ss && ss.online ? io.sockets.sockets.get(ss.sid) : null;
const ses = s => sess.get(s.data.tk);
const lobby = r => io.to(r.id).emit('lobby', { code: r.priv ? r.id : null, n: r.n, players: r.pl.map(t => ({ name: sess.get(t).name, ready: r.ready.has(t) })) });
const info = (r, ss) => ({ n: r.n, idx: ss.idx, names: r.pl.map(t => sess.get(t).name), looks: r.pl.map(t => sess.get(t).looks) });
const setName = (ss, d) => { const n = clean(d && d.name); if (n) ss.name = n; const l = d && d.looks; if (l && typeof l === 'object') ss.looks = { g: l.g === 'f' ? 'f' : 'm', c: Math.abs(l.c | 0) % 8, n: Math.min(99, Math.max(0, l.n | 0)) } };
function newRoom(n, priv) { const r = { id: mkCode(), n, priv, pl: [], ready: new Set(), m: null, done: false, dc: null, rematch: new Set(), gone: false, del: null }; rooms.set(r.id, r); return r }
function add(r, ss) { r.pl.push(ss.tk); ss.room = r.id; ss.idx = r.pl.length - 1; const s = sk(ss); s && s.join(r.id) }
function finish(r, win, ff) {
  if (r.done) return; r.done = true; clearTimeout(r.dc); if (r.m) r.m.phase = 'over';
  io.to(r.id).emit('over', { win, g: r.m ? r.m.g : [0, 0], ff: !!ff });
  if (ff) r.gone = true;                      // a player forfeited/left: no rematch possible
  r.rematch.clear(); clearTimeout(r.del);
  r.del = setTimeout(() => { r.pl.forEach(t => { const x = sess.get(t); if (x && x.room === r.id) x.room = null }); rooms.delete(r.id) }, 180000);   // room stays 3 min for a rematch
}
function leave(ss) {
  Q[1] = Q[1].filter(t => t !== ss.tk); Q[2] = Q[2].filter(t => t !== ss.tk);
  const r = rooms.get(ss.room); if (!r) { ss.room = null; return }
  const s = sk(ss); s && s.leave(r.id);
  if (!r.m) { r.pl = r.pl.filter(t => t !== ss.tk); r.ready.delete(ss.tk); r.pl.forEach((t, i) => sess.get(t).idx = i); ss.room = null; if (!r.pl.length) rooms.delete(r.id); else lobby(r) }
  else {
    if (!r.done) finish(r, 1 - r.m.P[ss.idx].t, true);
    r.gone = true; io.to(r.id).emit('peerleft'); ss.room = null;
    if (!r.pl.some(t => { const x = sess.get(t); return x && x.room === r.id })) { clearTimeout(r.del); rooms.delete(r.id) }
  }
}
function begin(r) {
  r.m = new Match(r.n, (ev, d) => ev === 'over' ? finish(r, d.win, false) : io.to(r.id).emit(ev, d));
  r.pl.forEach((t, i) => r.m.P[i].name = sess.get(t).name);
  r.pl.forEach(t => { const ss = sess.get(t), x = sk(ss); x && x.emit('start', info(r, ss)) }); r.m.start();
}
io.on('connection', s => {
  s.on('auth', d => {
    const tk = String(d && d.token || ''); if (!/^[a-z0-9]{8,40}$/.test(tk)) return;
    let ss = sess.get(tk); if (!ss) { ss = { tk, name: 'Player' + crypto.randomInt(100, 999), looks: { g: 'm', c: 0, n: 7 }, room: null, idx: -1 }; sess.set(tk, ss) }
    setName(ss, d); ss.sid = s.id; ss.online = true; ss.seen = Date.now(); s.data.tk = tk;
    const r = rooms.get(ss.room);
    if (r && r.m && !r.done) { s.join(r.id); s.emit('resume', info(r, ss)); if (r.m.paused && r.pl.every(t => sess.get(t).online)) { r.m.paused = false; clearTimeout(r.dc); io.to(r.id).emit('resumed') } }
    else if (r && !r.m) { s.join(r.id); lobby(r) }
  });
  s.on('queue', d => {
    const ss = ses(s); if (!ss) return; const mode = d && d.mode === 2 ? 2 : 1, need = mode === 2 ? 4 : 2; setName(ss, d);
    if (ss.room) leave(ss); Q[1] = Q[1].filter(t => t !== ss.tk); Q[2] = Q[2].filter(t => t !== ss.tk); Q[mode].push(ss.tk);
    Q[mode] = Q[mode].filter(t => sess.get(t).online);
    if (Q[mode].length >= need) { const r = newRoom(need, false); Q[mode].splice(0, need).forEach(t => add(r, sess.get(t))); lobby(r) }
    else Q[mode].forEach(t => { const x = sk(sess.get(t)); x && x.emit('queued', { have: Q[mode].length, need }) });
  });
  s.on('create', d => { const ss = ses(s); if (!ss) return; setName(ss, d); if (ss.room) leave(ss); const r = newRoom(d && d.n === 4 ? 4 : 2, true); add(r, ss); lobby(r) });
  s.on('join', d => {
    const ss = ses(s); if (!ss) return; setName(ss, d); const r = rooms.get(String(d && d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5));
    if (!r || !r.priv || r.done) return s.emit('err', { msg: 'Room পাওয়া যায়নি' });
    if (r.pl.includes(ss.tk)) return lobby(r); if (r.m) return s.emit('err', { msg: 'ম্যাচ শুরু হয়ে গেছে' }); if (r.pl.length >= r.n) return s.emit('err', { msg: 'Room ভর্তি' });
    if (ss.room) leave(ss); add(r, ss); lobby(r);
  });
  s.on('ready', () => { const ss = ses(s), r = ss && rooms.get(ss.room); if (!r || r.m) return; r.ready.add(ss.tk); lobby(r); if (r.pl.length === r.n && r.ready.size === r.n) begin(r) });
  s.on('rematch', () => {
    const ss = ses(s), r = ss && rooms.get(ss.room); if (!r || !r.done || r.gone || r.pl.length !== r.n) return;
    r.rematch.add(ss.tk); io.to(r.id).emit('rematchVotes', { have: r.rematch.size, need: r.n });
    if (r.rematch.size === r.n) { clearTimeout(r.del); r.done = false; r.rematch.clear(); r.ready.clear(); begin(r) }
  });
  s.on('in', d => { const ss = ses(s), r = ss && rooms.get(ss.room); if (!r || !r.m || !d) return; const p = r.m.P[ss.idx]; if (!p) return; const mx = +d.mx, mz = +d.mz; p.mx = isFinite(mx) ? Math.max(-1, Math.min(1, mx)) : 0; p.mz = isFinite(mz) ? Math.max(-1, Math.min(1, mz)) : 0; p.dash = d.d ? 1 : 0; p.inT = performance.now() });
  s.on('pg', cb => { if (typeof cb === 'function') cb() });     // app-level ping: the client measures round-trip time for movement prediction
  s.on('act', d => { const ss = ses(s), r = ss && rooms.get(ss.room); if (!r || !r.m || r.done || !d) return; r.m.act(ss.idx, d.k, d.ax == null ? null : +d.ax) });
  // ---- in-match chat: only for players who are members of an active (running, not finished) online match; identity comes from the server session, never from the client
  s.on('chat', d => {
    const ss = ses(s), r = ss && rooms.get(ss.room);
    if (!r || !r.m || r.done || !r.pl.includes(ss.tk) || !s.rooms.has(r.id) || !d || typeof d.t !== 'string') return;
    const now = Date.now(); ss.chT = (ss.chT || []).filter(t => now - t < 10000);
    if (ss.chT.length >= 5 || now - (ss.chL || 0) < 600) { s.emit('chaterr', 'rate'); return }               // max 5 messages / 10 s, min 0.6 s apart
    const t = Array.from(d.t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('');
    if (!t) return; ss.chT.push(now); ss.chL = now;
    io.to(r.id).emit('chat', { i: ss.idx, n: ss.name, t });
  });
  s.on('cancel', () => { const ss = ses(s); ss && leave(ss) }); s.on('leave', () => { const ss = ses(s); ss && leave(ss) });
  s.on('disconnect', () => {
    const ss = ses(s); if (!ss || ss.sid !== s.id) return; ss.online = false; ss.seen = Date.now();
    Q[1] = Q[1].filter(t => t !== ss.tk); Q[2] = Q[2].filter(t => t !== ss.tk);
    const r = rooms.get(ss.room); if (!r) return; if (!r.m) return leave(ss); if (r.done) return;
    r.m.paused = true; io.to(r.id).emit('paused', { name: ss.name, secs: Math.round(RESUME_MS / 1000) }); clearTimeout(r.dc);
    r.dc = setTimeout(() => { const off = r.pl.map(t => sess.get(t)).find(x => !x.online); finish(r, off ? 1 - r.m.P[off.idx].t : 0, true) }, RESUME_MS);
  });
});
// ---- game loop: fixed 60 Hz simulation driven by real elapsed time (no slow-down when the host is busy), compact 30 Hz snapshots ----
const STEP = 1 / 60, SNAP_EVERY = +process.env.SNAP_EVERY || 2, r2 = v => Math.round(v * 100) / 100;
function snap(r, full) {
  const m = r.m, sh = m.sh, mk = m.sc[0] + ',' + m.sc[1] + ',' + m.g[0] + ',' + m.g[1] + ',' + m.gno + ',' + Math.floor(m.mt) + ',' + m.srv;
  const o = { t: Math.round(performance.now()), ph: m.phase,
    p: m.P.map(p => [r2(p.x), r2(p.z), r2(p.y), r2(p.sw), r2(p.ph)]), q: m.P.map(p => Math.round(p.st) * 2 + (p.ex ? 1 : 0)),   // q = stamina*2 + exhausted flag
    sh: [r2(sh.x), r2(sh.y), r2(sh.z), r2(sh.vx), r2(sh.vy), r2(sh.vz), sh.live ? 1 : 0] };
  if (full || mk !== r.mk) { r.mk = mk; o.sc = m.sc; o.g = m.g; o.gno = m.gno; o.mt = Math.floor(m.mt); o.srv = m.srv }            // score / games / clock only when they change (client keeps the last values)
  return o;
}
let lastT = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now(); acc = Math.min(acc + (now - lastT) / 1000, .25); lastT = now; let steps = 0;
  while (acc >= STEP) { acc -= STEP; steps++; for (const r of rooms.values()) { if (!r.m || r.done) continue;
    for (const p of r.m.P) if (p.inT && now - p.inT > 700) { p.mx = p.mz = 0; p.dash = 0 }   // no input for 0.7 s (tab hidden / connection stalled): stop instead of running on
    r.m.tick(STEP) } }
  if (steps) for (const r of rooms.values()) { if (!r.m || r.done) continue;
    r.sn = (r.sn || 0) + steps; if (r.sn < (r.m.paused ? 15 : SNAP_EVERY)) continue; r.sn = 0; r.sf = (r.sf || 0) + 1;
    io.to(r.id).volatile.emit('s', snap(r, r.sf % 15 === 1)) }
}, 8);
setInterval(() => { for (const [k, v] of sess) if (!v.online && !v.room && Date.now() - v.seen > 600000) sess.delete(k) }, 60000);
const PORT = process.env.PORT || 3000; srv.listen(PORT, () => console.log('Badminton Arena server on :' + PORT));
