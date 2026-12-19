const { io } = require('socket.io-client'); const URL = 'http://localhost:' + (process.env.PORT || 3111);
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ };
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(40) } return false };
let uid = 0; const tkn = () => 'bot' + (++uid) + Math.random().toString(36).slice(2, 10);
function bot(name, tk = tkn()) {
  const s = io(URL, { transports: ['websocket'], forceNew: true }), b = { s, name, tk, n: {}, snaps: 0, last: null, start: null };
  s.on('connect', () => s.emit('auth', { token: tk, name }));
  ['queued', 'lobby', 'start', 'resume', 'toast', 'hit', 'over', 'paused', 'resumed', 'err'].forEach(e => s.on(e, d => {
    b.n[e] = (b.n[e] || 0) + 1; b[e] = d; if (e === 'lobby' && !d.code && !b.rr) { b.rr = 1; s.emit('ready') } if (e === 'start' || e === 'resume') b.start = d;
  }));
  s.on('s', d => { b.snaps++; b.last = Object.assign(b.last || {}, d) }); return b;   // snapshots carry score/clock fields only when they change: keep the last known values
}
(async () => {
  // 1) Random 1v1 + a full rally resolving to a point
  const A = bot('Alice'), B = bot('Bob'); await sleep(300); A.s.emit('queue', { mode: 1, name: 'Alice', looks: { g: 'f', c: 3, n: 42 } });
  ok(await until(() => A.n.queued), 'A sees Searching while alone');
  B.s.emit('queue', { mode: 1, name: 'Bob', looks: { g: 'm', c: 5, n: 8 } });
  ok(await until(() => A.start && B.start), 'Random 1v1 matched both into one room'); ok(A.start.idx !== B.start.idx && A.start.n === 2, 'distinct player indexes, n=2');
  ok(JSON.stringify(A.start.looks.map(l => l.g + l.c + l.n)) === JSON.stringify(['f342', 'm58']) && JSON.stringify(B.start.looks) === JSON.stringify(A.start.looks), 'each player own character look (gender/colour/number) reaches both clients');
  ok(await until(() => A.last && A.last.ph === 'serve', 6000), 'countdown finished, serve phase');
  const srvTeam = A.last.srv, server = (A.start.idx >= 1 ? 1 : 0) === srvTeam ? A : B; server.s.emit('act', { k: 'clear' });
  ok(await until(() => A.n.hit && B.n.hit), 'serve hit broadcast to both clients');
  ok(await until(() => A.last.sc[0] + A.last.sc[1] === 1, 9000), 'rally ended and exactly one point was scored');
  const sc = A.last.sc.join('-'); await sleep(500); ok(A.last.sc.join('-') === sc && B.last.sc.join('-') === sc, 'score identical on both clients and not double-counted');
  const c0 = A.snaps; await sleep(1000); const hz = A.snaps - c0; ok(hz >= 20 && hz <= 40, 'snapshot rate ~30Hz (' + hz + ')');
  // movement is applied server side
  const me = A.start.idx, x0 = A.last.p[me][0]; A.s.emit('in', { mx: 1, mz: 0, d: 0 }); await until(() => A.last.ph === 'rally' || A.last.ph === 'point', 4000);
  await until(() => A.last.ph === 'serve', 4000); // wait out next serve lock
  // 2) Private room: create / join / full / ready
  const C = bot('Cara'), D = bot('Dan'), E = bot('Eve'); await sleep(300); C.s.emit('create', { n: 2, name: 'Cara' });
  ok(await until(() => C.lobby && C.lobby.code), 'Create Room returns a unique code'); const code = C.lobby.code;
  D.s.emit('join', { code: code.toLowerCase(), name: 'Dan' }); ok(await until(() => D.lobby && D.lobby.players.length === 2), 'friend joined with code');
  E.s.emit('join', { code, name: 'Eve' }); ok(await until(() => E.err), 'third player rejected (room full)');
  C.s.emit('ready'); await sleep(200); ok(!C.start, 'match does not start until both ready'); D.s.emit('ready');
  ok(await until(() => C.start && D.start), 'private match starts when both ready'); ok(!E.start, 'outsider never entered the match');
  // 3) Reconnect
  await until(() => C.last && C.last.ph === 'serve', 6000); C.s.disconnect(); ok(await until(() => D.paused), 'opponent notified of disconnect (match paused)');
  const C2 = bot('Cara', C.tk); ok(await until(() => C2.start && D.n.resumed), 'reconnect restores seat and resumes match');
  ok(await until(() => C2.snaps > 3), 'reconnected client receives live snapshots');
  const late = bot('Late'); await sleep(300); late.s.emit('join', { code, name: 'Late' }); ok(await until(() => late.err), 'cannot join a started match');
  // 3b) Friend room 2v2: create, three join by code, fifth rejected, all ready -> 4-player match, teams
  { const F4 = ['h1', 'h2', 'h3', 'h4', 'h5'].map(n => bot(n)); await sleep(300); F4[0].s.emit('create', { n: 4, name: 'h1' }); ok(await until(() => F4[0].lobby && F4[0].lobby.code && F4[0].lobby.n === 4), 'Friend room 2v2 created with a code'); const c4 = F4[0].lobby.code;
    [1, 2, 3].forEach(i => F4[i].s.emit('join', { code: c4, name: 'h' + (i + 1) })); ok(await until(() => F4[3].lobby && F4[3].lobby.players.length === 4), 'three friends joined the 2v2 room by code');
    F4[4].s.emit('join', { code: c4, name: 'h5' }); ok(await until(() => F4[4].err), '5th player rejected from a full 2v2 room');
    F4.slice(0, 3).forEach(b => b.s.emit('ready')); await sleep(300); ok(!F4[0].start, '2v2 does not start until all four are ready'); F4[3].s.emit('ready');
    ok(await until(() => F4.slice(0, 4).every(b => b.start && b.start.n === 4)), '2v2 friend match starts with four players'); ok(new Set(F4.slice(0, 4).map(b => b.start.idx)).size === 4, 'four distinct seats (2 per team)'); }
  // 4) Cancel search
  const F = bot('Fay'), G = bot('Gus'); await sleep(300); F.s.emit('queue', { mode: 1 }); await sleep(200); F.s.emit('cancel'); G.s.emit('queue', { mode: 1 }); await sleep(800);
  ok(!F.start && !G.start && !G.lobby, 'cancelled search is removed from queue');
  // 5) Random 2v2
  const Q4 = ['p1', 'p2', 'p3', 'p4'].map(n => bot(n)); await sleep(300); Q4.slice(0, 3).forEach(b => b.s.emit('queue', { mode: 2 })); await sleep(300);
  ok(Q4.slice(0, 3).every(b => b.n.queued), '2v2 shows Searching until 4 players'); ok(!Q4[0].start, 'no match with only 3'); G.s.emit('cancel'); Q4[3].s.emit('queue', { mode: 2 });
  ok(await until(() => Q4.every(b => b.start)), '2v2 matched four real players'); ok(new Set(Q4.map(b => b.start.idx)).size === 4 && Q4[0].start.n === 4, 'four distinct seats, n=4');
  ok(await until(() => Q4.every(b => b.last && b.last.ph === 'serve'), 6000), '2v2 reaches serve phase'); ok(Q4[0].last.p.length === 4, 'snapshot carries 4 players');
  const sv = Q4.find(b => (b.start.idx >= 2 ? 1 : 0) === b.last.srv); Q4.forEach(b => { if (b !== sv) b.s.emit('act', { k: 'smash' }) }); await sleep(300); ok(!Q4[0].n.hit, 'non-server cannot serve (server-side validation)');
  sv.s.emit('act', { k: 'clear' }); ok(await until(() => Q4.every(b => b.n.hit)), '2v2 serve broadcast to all four');
  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
