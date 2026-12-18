// Unit tests for the authoritative rules engine (game.js). Run: node test/rules.js
const { Match } = require('../game'); let fails = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ };
function mk(players, srv = 0) { const ev = []; const m = new Match(players, (e, d) => ev.push([e, d])); m.srv = srv; m.start(); m.cd = 0; m.tick(1 / 60); m.ev = ev; return m }
function land(m, x, z, team, sv = false, sx) { const s = m.sh; m.phase = 'rally'; s.live = true; s.sv = sv; if (sx != null) s.sx = sx; s.last = team; s.x = x; s.z = z; s.y = .02; s.vx = s.vy = s.vz = 0; m.land() }
const pt = (m, w) => { m.phase = 'rally'; m.point(w, 't'); m.tm = 0; m.tick(1 / 60) };
// ---------- scoring ----------
{ let m = mk(2); m.sc = [20, 20]; m.phase = 'rally'; m.point(0, 'x'); ok(m.sc[0] === 21 && m.gw === -1, '20-20 -> 21-20 is NOT a game win (need 2 clear)');
  m.phase = 'rally'; m.point(0, 'x'); ok(m.sc[0] === 22 && m.gw === 0, '22-20 wins the game (win by 2)');
  m = mk(2); m.sc = [29, 29]; m.phase = 'rally'; m.point(1, 'x'); ok(m.gw === 1 && m.sc[1] === 30, '29-29 -> 30th point wins (cap at 30)');
  m = mk(2); m.sc = [20, 19]; m.phase = 'rally'; m.point(0, 'x'); ok(m.gw === 0, '21-19 wins the game');
  m = mk(2); m.sc = [20, 18]; m.phase = 'rally'; m.point(1, 'x'); ok(m.gw === -1, '20-19 is not a win');
  m = mk(2); m.sc = [20, 0]; m.phase = 'rally'; m.point(0, 'x'); ok(m.gw === 0 && m.sc[0] === 21, '21-0 wins the game'); }
// ---------- best of 3 ----------
{ let m = mk(2, 0); let over = null; m.emit = (e, d) => { if (e === 'over') over = d };
  m.sc = [20, 5]; m.phase = 'rally'; m.point(0, 'x'); m.tm = 0; m.tick(1 / 60);
  ok(m.g[0] === 1 && m.sc[0] === 0 && m.gno === 2 && m.srv === 0 && over === null, 'after game 1: games 1-0, scores reset, game 2, winner serves first');
  m.sc = [10, 20]; m.phase = 'rally'; m.point(1, 'x'); m.tm = 0; m.tick(1 / 60);
  ok(m.g[1] === 1 && m.gno === 3 && !over, 'game 2 to the other side -> 1-1, game 3 starts');
  m.sc = [20, 3]; m.phase = 'rally'; m.point(0, 'x'); m.tm = 0; m.tick(1 / 60);
  ok(over && over.win === 0 && m.phase === 'over' && m.g[0] === 2, 'first to two games wins the match (2-1) and the match ends'); }
{ let m = mk(2, 1); let over = null; m.emit = (e, d) => { if (e === 'over') over = d }; m.g = [0, 1]; m.sc = [3, 20]; m.phase = 'rally'; m.point(1, 'x'); m.tm = 0; m.tick(1 / 60); ok(over && over.win === 1, 'match ends 2-0 (no third game)'); }
// ---------- service court / parity (singles) ----------
{ const m = mk(2, 0); const s = m.P[m.svI]; ok(m.phase === 'serve' && s.x > 0 && s.z > 0, 'singles: 0-0 serve from RIGHT court (team 0 right = +x)');
  const r = m.P[m.rcI]; ok(r.x < 0 && r.z < 0, 'singles: receiver stands in diagonal court');
  m.sc[0] = 1; m.startServe(); ok(m.P[m.svI].x < 0, 'singles: odd score serves from LEFT court');
  const m1 = mk(2, 1); ok(m1.P[m1.svI].x < 0 && m1.P[m1.svI].z < 0, 'team 1 (far side) 0-0 serves from its own right court (-x)'); }
// ---------- landing: singles vs doubles boundaries ----------
{ let m = mk(2, 0); land(m, 2.50, -4, 0); ok(m.sc[0] === 1, 'singles: x=2.50 inside singles line -> point for hitter');
  m = mk(2, 0); land(m, 2.70, -4, 0); ok(m.sc[1] === 1, 'singles: x=2.70 (doubles alley) is OUT in singles');
  m = mk(4, 0); land(m, 2.70, -4, 0); ok(m.sc[0] === 1, 'doubles: x=2.70 is IN (full width 6.10 m)');
  m = mk(4, 0); land(m, 3.20, -4, 0); ok(m.sc[1] === 1, 'doubles: x=3.20 beyond side line is OUT');
  m = mk(2, 0); land(m, 0, -6.8, 0); ok(m.sc[1] === 1, 'z=6.8 beyond back line is OUT');
  m = mk(2, 0); land(m, 0, -6.6, 0); ok(m.sc[0] === 1, 'z=6.6 inside back line is IN');
  m = mk(2, 0); land(m, 0, 4, 0); ok(m.sc[1] === 1, 'shuttle landing on hitter own side -> opponent scores'); }
// ---------- serve rules ----------
{ let m = mk(2, 0); const sx = m.sh.sx; land(m, -sx, -4, 0, true, sx); ok(m.sc[0] === 1, 'singles serve into diagonal court is good');
  m = mk(2, 0); land(m, sx, -4, 0, true, sx); ok(m.sc[1] === 1, 'serve into the straight (non-diagonal) court is a FAULT');
  m = mk(2, 0); land(m, -sx, -1.2, 0, true, sx); ok(m.sc[1] === 1, 'serve short of the short service line is a FAULT');
  m = mk(4, 0); const sx4 = m.sh.sx; land(m, -sx4, -6.2, 0, true, sx4); ok(m.sc[1] === 1, 'doubles: serve beyond long service line (5.94 m) is a FAULT');
  m = mk(2, 0); land(m, -m.sh.sx, -6.2, 0, true, m.sh.sx); ok(m.sc[0] === 1, 'singles: long serve up to the back line is good');
  m = mk(2, 0); m.hit(m.svI, 'sv_m', .1, 0); const sh = m.sh; ok(m.phase === 'rally' && sh.sv && sh.last === 0 && sh.live, 'serve hit puts shuttle in play flagged as service');
  m = mk(2, 0); m.phase = 'rally'; m.sh.live = true; m.sh.last = 0; m.sh.x = 0; m.sh.z = .2; m.sh.y = 1.0; m.sh.vz = -5; m.flight(1 / 60); m.sh.z = .03; m.sh.vz = -5; m.sh.y = 1.2; m.flight(1 / 60); ok(m.phase === 'point' && m.sc[1] === 1, 'shuttle below net height at the net = point to opponent'); }
// ---------- doubles rotation + receiver ----------
{ let m = mk(4, 0); const a = m.svI; ok(m.sh.sx > 0 && a === 0, 'doubles 0-0: player 0 serves from right court');
  pt(m, 0); ok(m.sc[0] === 1 && m.svI === a && m.P[m.svI].x < 0, 'serving side wins point: SAME server continues, now from the LEFT court (partners swapped)');
  pt(m, 0); ok(m.svI === a && m.P[m.svI].x > 0, 'after 2nd point same server is back on the right court');
  pt(m, 1); ok(m.srv === 1 && m.sc[1] === 1, 'receiving side wins rally: serve passes to them');
  ok(m.svI >= 2, 'new serving team member serves (not the old team)');
  const m2 = mk(4, 0); m2.hit(m2.svI, 'sv_m', .1, 0); m2.sh.x = 0; m2.sh.z = -2.5; m2.sh.y = 1.2; const partner = [2, 3].find(i => i !== m2.rcI), p = m2.P[partner]; p.x = m2.sh.x; p.z = m2.sh.z; m2.act(partner, 'clear', 0);
  ok(m2.sh.last === 0, 'doubles: the receiver\'s PARTNER cannot return the serve'); const rc = m2.P[m2.rcI]; rc.x = m2.sh.x; rc.z = m2.sh.z; m2.act(m2.rcI, 'clear', 0); ok(m2.sh.last === 1, 'doubles: the diagonal receiver can return the serve');
  const m3 = mk(2, 0); m3.hit(m3.svI, 'sv_m', .1, 0); const sv = m3.P[0]; sv.x = m3.sh.x; sv.z = m3.sh.z; m3.sh.y = 1.2; m3.act(0, 'clear', 0); ok(m3.sh.last === 0, 'same side cannot hit twice in a row'); }
// ---------- shot characteristics (same hitter position for every shot) ----------
{ const out = {}; for (const k of ['smash', 'clear', 'drop', 'lift', 'net']) { const m = mk(2, 0); m.phase = 'rally'; const p = m.P[0]; p.x = 0; p.z = 3; m.sh.x = 0; m.sh.z = 3; m.sh.y = 2.2; m.sh.last = 1; m.sh.sv = false; m.sh.live = true; p.cd = 0; m.act(0, k, 0);
    let mx = 0, t = 0, v0 = Math.hypot(m.sh.vx, m.sh.vy, m.sh.vz); const m0 = m; while (m0.sh.live && t < 6) { m0.flight(.01); mx = Math.max(mx, m0.sh.y); t += .01 } out[k] = { apex: mx, depth: Math.abs(m0.sh.z), v0, net: m0.ev.some(e => e[0] === 'toast' && e[1].m === 'Net') } }
  console.log('     shot table (depth from net m / apex m / launch speed):', Object.entries(out).map(([k, v]) => `${k}=${v.depth.toFixed(1)}/${v.apex.toFixed(1)}/${v.v0.toFixed(0)}`).join('  '));
  for (const k in out) ok(!out[k].net, k + ' from a normal hitting position clears the net');
  { const bad = []; for (const z of [1.5, 2.5, 3.5, 4.5, 5.5]) for (const y of [2.1, 2.4, 2.7]) { const m = mk(2, 0); m.phase = 'rally'; const p = m.P[0]; p.x = 0; p.z = z; m.sh.x = 0; m.sh.z = z; m.sh.y = y; m.sh.last = 1; m.sh.sv = false; m.sh.live = true; p.cd = 0; m.act(0, 'smash', 0); let t = 0; while (m.sh.live && t < 6) { m.flight(.01); t += .01 } if (m.ev.some(e => e[0] === 'toast' && e[1].m === 'Net')) bad.push(z + '/' + y) } ok(bad.length === 0, 'smash clears the net from every position z=1.5..5.5 m, y=2.1..2.7 m' + (bad.length ? ' (net: ' + bad.join(',') + ')' : '')) }
  ok(out.smash.v0 > out.clear.v0 * 1.2, 'smash is the fastest shot'); ok(out.clear.depth > 4.5, 'clear lands deep (>4.5 m past the net)'); ok(out.drop.depth < 3, 'drop lands short (<3 m)'); ok(out.net.depth < out.drop.depth + .5, 'net shot lands close to the net');
  ok(out.lift.apex > out.clear.apex - .5 && out.lift.apex > 5, 'lift goes high'); ok(out.smash.apex < out.clear.apex, 'smash is flat/steep (lower apex than clear)'); }
console.log(fails ? `\n${fails}/${n} FAILED` : `\nALL ${n} PASSED`); process.exit(fails ? 1 : 0);
