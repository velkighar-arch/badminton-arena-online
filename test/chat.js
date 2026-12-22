// Socket tests for in-match chat: 1v1 random, 2v2 random, friend rooms (1v1 + 2v2), isolation between rooms, validation, rate limit.
const { io } = require('socket.io-client'); const URL = 'http://localhost:' + (process.env.PORT || 3112);
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ };
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(40) } return false };
let uid = 0; const tkn = () => 'chat' + (++uid) + Math.random().toString(36).slice(2, 10);
function bot(name) {
  const tk = tkn(), s = io(URL, { transports: ['websocket'], forceNew: true }), b = { s, name, tk, msgs: [], errs: [], start: null, lobby: null, rr: 0 };
  s.on('connect', () => s.emit('auth', { token: tk, name }));
  s.on('chat', d => b.msgs.push(d)); s.on('chaterr', e => b.errs.push(e)); s.on('start', d => b.start = d); s.on('s', () => { });
  s.on('lobby', d => { b.lobby = d; if (!d.code && !b.rr) { b.rr = 1; s.emit('ready') } }); return b;
}
const say = (b, t) => b.s.emit('chat', { t });
(async () => {
  // ---------- Random 1v1 ----------
  const A = bot('Alice'), B = bot('Bob'), X = bot('Xavier'), Y = bot('Yara'); await sleep(300);
  A.s.emit('queue', { mode: 1, name: 'Alice' }); B.s.emit('queue', { mode: 1, name: 'Bob' });
  ok(await until(() => A.start && B.start), 'Random 1v1 started');
  // a second, unrelated 1v1 match running at the same time
  X.s.emit('queue', { mode: 1, name: 'Xavier' }); Y.s.emit('queue', { mode: 1, name: 'Yara' }); ok(await until(() => X.start && Y.start), 'second unrelated match started');
  say(A, 'Hello!'); ok(await until(() => A.msgs.length && B.msgs.length), 'Random 1v1: both players receive the message (sender too)');
  ok(B.msgs[0].t === 'Hello!' && B.msgs[0].n === 'Alice' && B.msgs[0].i === A.start.idx, 'sender name + index come from the server');
  await sleep(300); ok(X.msgs.length === 0 && Y.msgs.length === 0, 'players of another match do NOT receive it');
  // ---------- spoofing: client-provided identity ignored ----------
  await sleep(700); A.s.emit('chat', { t: 'I am admin', n: 'Admin', i: 1, room: X.start && 'ZZZZZ' }); await until(() => B.msgs.length >= 2);
  ok(B.msgs[1].n === 'Alice' && B.msgs[1].i === A.start.idx, 'spoofed name / index / room fields are ignored');
  // ---------- validation ----------
  await sleep(700); say(A, 'x'.repeat(500)); await until(() => B.msgs.length >= 3); ok(B.msgs[2].t.length === 80, 'long message cut to 80 characters (' + B.msgs[2].t.length + ')');
  await sleep(700); const n0 = B.msgs.length; A.s.emit('chat', { t: '   \u0000\u0007  ' }); A.s.emit('chat', { t: 123 }); A.s.emit('chat', null); A.s.emit('chat', {}); await sleep(500); ok(B.msgs.length === n0, 'empty / control-only / non-string / missing payloads are dropped');
  await sleep(700); say(A, 'a\u202Eb\n\n c'); await until(() => B.msgs.length > n0); ok(B.msgs[n0].t === 'a b c', 'control and bidi characters / newlines are normalised: "' + B.msgs[n0].t + '"');
  // ---------- rate limit ----------
  await sleep(11000); const n1 = B.msgs.length; for (let i = 0; i < 8; i++) say(B, 'spam' + i); await sleep(900);
  ok(B.msgs.length - n1 <= 1 && B.errs.includes('rate'), 'rapid messages rate-limited (delivered ' + (B.msgs.length - n1) + ' of 8, sender told "rate")');
  await sleep(11000); const n2 = A.msgs.length; for (let i = 0; i < 5; i++) { say(B, 'ok' + i); await sleep(700) } say(B, 'sixth'); await sleep(500);
  ok(A.msgs.length - n2 === 5, 'max 5 messages per 10 s (delivered ' + (A.msgs.length - n2) + ' of 6 at 0.7 s spacing)');
  // ---------- not in a match ----------
  const Z = bot('Zed'); await sleep(300); say(Z, 'hi from nowhere'); await sleep(400); ok(![A, B, X, Y].some(b => b.msgs.some(m => m.t === 'hi from nowhere')) && Z.msgs.length === 0, 'player not in any match cannot send');
  const L = bot('Lena'), M = bot('Max'); await sleep(300); L.s.emit('create', { n: 2, name: 'Lena' }); await until(() => L.lobby && L.lobby.code); M.s.emit('join', { code: L.lobby.code, name: 'Max' }); await until(() => M.lobby && M.lobby.players.length === 2);
  say(L, 'lobby chat'); await sleep(400); ok(L.msgs.length === 0 && M.msgs.length === 0, 'no chat in the lobby before the match starts');
  // ---------- Friend room 1v1 ----------
  L.s.emit('ready'); M.s.emit('ready'); ok(await until(() => L.start && M.start), 'Friend room 1v1 started'); await sleep(700);
  say(M, 'Nice Shot!'); ok(await until(() => L.msgs.length && M.msgs.length) && L.msgs[0].n === 'Max', 'Friend room 1v1: message delivered to both');
  await sleep(300); ok(A.msgs.every(m => m.t !== 'Nice Shot!') && X.msgs.length === 0, 'friend room message did not leak to other matches');
  // ---------- leaving ----------
  M.s.emit('leave'); await sleep(400); const nl = L.msgs.length; say(M, 'after leaving'); await sleep(400); ok(L.msgs.length === nl && M.msgs.every(m => m.t !== 'after leaving'), 'player who left the match can no longer chat');
  say(L, 'to nobody'); await sleep(400); ok(L.msgs.length === nl, 'chat disabled once the match is over');
  // ---------- Random 2v2 ----------
  const P = ['P1', 'P2', 'P3', 'P4'].map(bot); await sleep(300); P.forEach(b => b.s.emit('queue', { mode: 2, name: b.name })); ok(await until(() => P.every(b => b.start)), 'Random 2v2: four players matched');
  await sleep(700); say(P[2], 'Good Game!'); ok(await until(() => P.every(b => b.msgs.length === 1)), 'Random 2v2: all four players receive the message'); ok(P.every(b => b.msgs[0].n === 'P3' && b.msgs[0].i === P[2].start.idx), '2v2: sender identity correct');
  await sleep(300); ok(A.msgs.every(m => m.t !== 'Good Game!') && X.msgs.every(m => m.t !== 'Good Game!'), '2v2 message did not leak to the 1v1 matches');
  // ---------- Friend room 2v2 ----------
  const F = ['F1', 'F2', 'F3', 'F4'].map(bot); await sleep(300); F[0].s.emit('create', { n: 4, name: 'F1' }); await until(() => F[0].lobby && F[0].lobby.code); F.slice(1).forEach(b => b.s.emit('join', { code: F[0].lobby.code, name: b.name }));
  await until(() => F.every(b => b.lobby && b.lobby.players.length === 4)); F.forEach(b => b.s.emit('ready')); ok(await until(() => F.every(b => b.start)), 'Friend room 2v2 started'); await sleep(700);
  say(F[3], "Let's Play!"); ok(await until(() => F.every(b => b.msgs.length === 1)) && F.every(b => b.msgs[0].t === "Let's Play!"), 'Friend room 2v2: all four receive the message');
  await sleep(300); ok(P.every(b => b.msgs.length === 1), 'friend 2v2 message did not leak into the random 2v2 match');
  [A, B, X, Y, Z, L, M, ...P, ...F].forEach(b => b.s.close()); console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
