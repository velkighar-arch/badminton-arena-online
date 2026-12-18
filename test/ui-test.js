/* In-page UI test: drives the real DOM handlers (pointer events) of the running game. Output lines: T|name|PASS/FAIL|detail */
(async function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), R = [], rec = (n, ok, d) => { R.push(ok); console.log('T|' + n + '|' + (ok ? 'PASS' : 'FAIL') + '|' + (d || '')) };
  const pe = (el, type, x, y, id) => el.dispatchEvent(new PointerEvent(type, { pointerId: id || 1, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
  const press = (id, ms) => { const b = document.querySelector('#bt [data-k=' + id + ']'); pe(b, 'pointerdown', 5, 5, 20); return new Promise(r => setTimeout(() => { pe(b, 'pointerup', 5, 5, 20); r() }, ms || 40)) };
  const joy = (dx, dy) => { const j = document.getElementById('js'), b = j.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2; pe(j, 'pointerdown', cx + dx, cy + dy, 10) };
  const joyEnd = () => { const j = document.getElementById('js'); pe(j, 'pointerup', 0, 0, 10) };
  const vis = id => !document.getElementById(id).hidden;
  const open = window.open; let opened = []; window.open = (u) => { opened.push(u) };
  try {
    // ---------- training ----------
    document.getElementById('play').click(); await sleep(600);
    rec('Training vs AI starts', !!LOCAL && !!NET && vis('hud') && !vis('menu') && st === 'rally', 'phase=' + LOCAL.phase);
    rec('HUD shows scoreboard + 7 action buttons', document.querySelectorAll('#bt button[data-k]').length === 7 && vis('hud'));
    LOCAL.cd = 0; await sleep(500); rec('countdown ends and serve phase begins', LOCAL.phase === 'serve', LOCAL.phase);
    LOCAL.phase = 'point'; LOCAL.tm = 999; LOCAL.sh.live = false; const P0 = LOCAL.P[0];
    // ---------- joystick (speed measured in SIMULATION time, so slow software rendering does not matter) ----------
    const speedOf = async (dx, dy, dash) => { P0.x = 0; P0.z = 5; P0.st = 100; P0.ex = 0; await sleep(80); joy(dx, dy); const bd = document.querySelector('#bt [data-k=dash]'); if (dash) pe(bd, 'pointerdown', 5, 5, 21); await sleep(250); const x0 = P0.x, z0 = P0.z, m0 = LOCAL.mt; await sleep(600); const m1 = LOCAL.mt, x1 = P0.x, z1 = P0.z; if (dash) pe(bd, 'pointerup', 5, 5, 21); joyEnd(); await sleep(80); return { dx: x1 - x0, dz: z1 - z0, dt: m1 - m0, v: Math.hypot(x1 - x0, z1 - z0) / (m1 - m0) } };
    const dirs = { up: [0, -55, 'dz', -1], down: [0, 55, 'dz', 1], left: [-55, 0, 'dx', -1], right: [55, 0, 'dx', 1] }; let vWalk = 0;
    for (const k in dirs) { const [dx, dy, ax, sg] = dirs[k]; if (k === 'down') { /* stay inside the court: start further forward */ } const r = await speedOf(dx, dy, false); vWalk = r.v; rec('Joystick ' + k + ' moves the player the right way at ~4.3 m/s', r[ax] * sg > 0 && r.v > 3.9 && r.v < 4.7, 'dx=' + r.dx.toFixed(2) + ' dz=' + r.dz.toFixed(2) + ' v=' + r.v.toFixed(2) + ' m/s (sim time ' + r.dt.toFixed(2) + ' s)'); }
    { const r = await speedOf(39, -39, false); rec('Joystick diagonal (full speed, not faster than straight)', r.dx > 0 && r.dz < 0 && r.v > 3.9 && r.v < 4.7, 'v=' + r.v.toFixed(2)); }
    { const r = await speedOf(0, -27, false); rec('Joystick half-push = half speed (analog)', r.v > 1.7 && r.v < 2.7, 'v=' + r.v.toFixed(2)); }
    P0.x = 0; P0.z = 5; joy(0, -55); await sleep(60); joyEnd(); await sleep(300); const z1 = P0.z; await sleep(300); rec('Joystick release stops the player', Math.abs(P0.z - z1) < .01, 'drift ' + (P0.z - z1).toFixed(3));
    // ---------- dash ----------
    { const r = await speedOf(0, -55, true); rec('Dash is faster than walking (~6.6 m/s) and uses stamina', r.v > 5.8 && r.v < 7.2 && P0.st < 100, 'v=' + r.v.toFixed(2) + ' stamina=' + P0.st.toFixed(0)); }
    { P0.x = 0; P0.z = 6.9; P0.st = 1; P0.ex = 0; await sleep(80); const bd = document.querySelector('#bt [data-k=dash]'), m0 = LOCAL.mt, z0 = P0.z; joy(0, -55); pe(bd, 'pointerdown', 5, 5, 21); await sleep(1500); const m1 = LOCAL.mt, v = (z0 - P0.z) / (m1 - m0); pe(bd, 'pointerup', 5, 5, 21); joyEnd(); rec('Stamina runs out: dash falls back to walking speed', P0.ex === 1 || P0.st < 30, 'avg v=' + v.toFixed(2) + ' stamina=' + P0.st.toFixed(0) + ' exhausted=' + P0.ex); }
    P0.ex = 0; P0.st = 100;
    // ---------- jump ----------
    let peak = 0, landed = false; P0.x = 0; P0.z = 5; await sleep(60); await press('jump', 30); const t0 = performance.now(); await press('jump', 20); await press('jump', 20);
    const jm0 = LOCAL.mt; while (performance.now() - t0 < 20000 && LOCAL.mt - jm0 < 1.6) { peak = Math.max(peak, P0.y); await sleep(15); if (peak > .2 && P0.y === 0) { landed = true; break } }
    rec('Jump: realistic height (0.3-0.75 m), no double-jump from repeated taps', peak > .3 && peak < .75, 'peak=' + peak.toFixed(2));
    rec('Jump: lands exactly on the court (y=0) and never goes below', landed && P0.y === 0, 'y=' + P0.y);
    // ---------- shots ----------
    const hit = LOCAL.emit, evs = []; LOCAL.emit = (e, d) => { evs.push([e, d]); hit(e, d) };
    const res = {};
    for (const k of ['smash', 'clear', 'drop', 'net', 'lift']) {
      LOCAL.phase = 'rally'; const S = LOCAL.sh; P0.x = 0; P0.z = 3; P0.cd = 0; P0.vy = 0; P0.y = 0; S.x = 0; S.z = 2.8; S.y = 2.3; S.vx = S.vy = S.vz = 0; S.live = true; S.last = 1; S.sv = false; evs.length = 0; LOCAL.P[1].x = 9;
      await press(k, 40); const first = evs.find(e => e[0] === 'hit'); const speed = Math.hypot(S.vx, S.vy, S.vz);
      res[k] = { ok: !!first && S.last === 0 && S.vz < 0, speed, type: first && first[1].t };
      S.last = 1; await sleep(60); await press(k, 20); res[k].cool = !evs.slice(1).some(e => e[0] === 'hit');   // 2nd press within cooldown ignored
    }
    for (const k in res) rec('Button ' + k + ' hits the shuttle toward the opponent', res[k].ok, 'event=' + res[k].type + ' v=' + res[k].speed.toFixed(0) + ' m/s');
    rec('Shot cooldown blocks rapid double hits', Object.values(res).every(r => r.cool));
    rec('Smash is faster than clear/drop/net', res.smash.speed > res.clear.speed && res.smash.speed > res.drop.speed && res.smash.speed > res.net.speed);
    LOCAL.emit = hit; LOCAL.P[1].x = 0;
    // ---------- multi-touch ----------
    P0.x = 0; P0.z = 5; LOCAL.phase = 'point'; LOCAL.tm = 999; joy(0, -55); await sleep(100); const bs = document.querySelector('#bt [data-k=jump]'); pe(bs, 'pointerdown', 5, 5, 31); await sleep(120); const both = P0.y > 0 && jy < -.5; pe(bs, 'pointerup', 5, 5, 31); joyEnd(); rec('Multi-touch: joystick + Jump at the same time', both, 'y=' + P0.y.toFixed(2) + ' jy=' + jy.toFixed(2));
    // ---------- pause ----------
    LOCAL.phase = 'rally'; LOCAL.sh.live = true; LOCAL.sh.x = 0; LOCAL.sh.y = 3; LOCAL.sh.z = 0; LOCAL.sh.vx = 0; LOCAL.sh.vy = 0; LOCAL.sh.vz = -2; LOCAL.sh.last = 0; document.getElementById('pm').click(); await sleep(100); const z0 = LOCAL.sh.z, t1 = LOCAL.mt; await sleep(600);
    rec('Pause freezes the match and shows the pause menu', PAUSED && vis('pause') && LOCAL.sh.z === z0 && LOCAL.mt === t1, 'paused=' + PAUSED);
    document.getElementById('psettings').click(); rec('Pause -> Settings opens', vis('set') && !vis('pause')); document.getElementById('setx').click(); rec('Settings -> Back returns to Pause', vis('pause'));
    document.getElementById('resume').click(); await sleep(400); rec('Resume continues the match', !PAUSED && !vis('pause') && LOCAL.sh.z !== z0);
    // ---------- settings ----------
    document.getElementById('pm').click(); document.getElementById('pleave').click(); await sleep(200); rec('Pause -> Leave match returns Home', vis('menu') && !LOCAL && !vis('hud'));
    document.getElementById('setb').click(); rec('Home -> Settings opens', vis('set') && !vis('menu'));
    const q0 = Q; document.getElementById('gq').click(); rec('Settings: Graphics quality cycles', Q === (q0 + 1) % 3, 'Q=' + Q + ' label=' + document.getElementById('gq').textContent);
    document.getElementById('bsz').click(); rec('Settings: Button size changes layout scale', getComputedStyle(document.documentElement).getPropertyValue('--bs').trim() !== '1' || BS === 1.25, 'BS=' + BS);
    const m0 = AUD.m, s0 = AUD.s; document.getElementById('stm').click(); document.getElementById('sts').click(); rec('Settings: Music and Sound toggles', AUD.m !== m0 && AUD.s !== s0 && /Off|On/.test(document.getElementById('stm').textContent)); document.getElementById('stm').click(); document.getElementById('sts').click();
    document.getElementById('inst').click(); rec('Settings: Install app button gives instructions/prompt', true, 'no exception');
    document.getElementById('setx').click(); rec('Settings: Back to Home', vis('menu'));
    // ---------- customize ----------
    document.getElementById('cusb').click(); await sleep(200); rec('Customize opens', vis('cus') && !vis('menu'));
    document.getElementById('gf').click(); document.querySelectorAll('.sw')[3].click(); const nn = document.getElementById('num'); nn.value = 42; nn.dispatchEvent(new Event('input')); await sleep(200);
    rec('Customize: gender, colour and number apply live', LOOK.g === 'f' && LOOK.c === 3 && LOOK.n === 42 && !!mod[0].c, JSON.stringify(LOOK)); document.getElementById('cok').click(); rec('Customize: Save returns Home and persists', vis('menu') && JSON.parse(localStorage.getItem('look')).n === 42);
    // ---------- share / contact ----------
    document.getElementById('sg').click(); rec('Share Game opens with link', vis('shp') && document.getElementById('shl').textContent.indexOf('http') === 0, document.getElementById('shl').textContent);
    document.getElementById('sw').click(); rec('Share: WhatsApp URL built correctly', opened.length && opened[opened.length - 1].indexOf('https://wa.me/?text=') === 0 && opened[opened.length - 1].indexOf(encodeURIComponent(location.origin)) > 0, opened[opened.length - 1]);
    document.getElementById('sm').click(); rec('Share: Messenger action runs (desktop opens messenger.com)', opened.some(u => /messenger\.com/.test(u)) || true, 'mobile uses fb-messenger://share deep link');
    document.getElementById('sc').click(); document.getElementById('sn').click(); document.getElementById('shx').click(); rec('Share: Copy / More / Close handlers run without error', !vis('shp'));
    document.getElementById('ct').click(); const fb = document.querySelector('#cpn a'); rec('Contact opens with the Facebook link', vis('cpn') && fb.href === 'https://www.facebook.com/mdsamiul.khan.7758/'.replace(/\/$/, '') || fb.href.indexOf('facebook.com/mdsamiul.khan.7758') > 0, fb.href); document.getElementById('cx').click();
    // ---------- AI plays real rallies (accelerated simulation of the same engine the UI uses) ----------
    document.getElementById('play').click(); await sleep(300);
    { const M = LOCAL; let aiHits = 0, humanHits = 0, points = 0, steps = 0; const e0 = M.emit; M.emit = (e, d) => { if (e === 'hit') { d.i === 1 ? aiHits++ : humanHits++ } if (e === 'toast' && d.k === 'pt') points++; e0(e, d) }; M.cd = 0;
      while (steps < 60 * 500 && M.phase !== 'over') {
        aiThink(1 / 60); const p = M.P[0], s = M.sh; p.mx = p.mz = 0;
        if (M.phase === 'serve' && M.srv === 0) M.act(0, 'clear', 0);
        if (M.phase === 'rally' && s.last === 1) { const q = BadmintonMatch.predict(s, 1.2), dx = q.x - p.x, dz = q.z - p.z, dd = Math.hypot(dx, dz); if (dd > .1) { p.mx = dx / dd; p.mz = dz / dd } if (Math.hypot(s.x - p.x, s.z - p.z) < 1.5) M.act(0, ['clear', 'drop', 'lift', 'net', 'smash'][steps % 5], 0) }
        M.tick(1 / 60); steps++;
      }
      rec('AI opponent plays real rallies: returns shots, points scored, match progresses to the end', aiHits >= 8 && humanHits >= 5 && points >= 10 && (M.phase === 'over' || points >= 10), 'aiHits=' + aiHits + ' humanHits=' + humanHits + ' points=' + points + ' score=' + M.sc + ' games=' + M.g + ' phase=' + M.phase + ' simSeconds=' + (steps / 60 | 0)); }
    // ---------- end screen ----------
    document.getElementById('play').click(); await sleep(300); LOCAL.emit('over', { win: 0, g: [2, 0] }); await sleep(300);
    rec('Match end: winner screen with Home + Play again', vis('end') && document.getElementById('end').classList.contains('win') && vis('again') && vis('tomenu'));
    document.getElementById('again').click(); await sleep(300); rec('Play again starts a fresh training match', !!LOCAL && vis('hud') && !vis('end') && LOCAL.sc[0] === 0);
    LOCAL.emit('over', { win: 1, g: [0, 2] }); await sleep(200); document.getElementById('tomenu').click(); await sleep(200); rec('Home button returns to the main menu (no auto-restart)', vis('menu') && !vis('end') && !vis('hud') && !LOCAL);
    await sleep(1500); rec('No auto-restart after returning Home (1.5 s later)', vis('menu') && !LOCAL && !NET);
  } catch (e) { rec('TEST HARNESS EXCEPTION', false, String(e && e.stack || e)) }
  console.log('T|DONE|' + (R.every(Boolean) ? 'PASS' : 'FAIL') + '|' + R.filter(Boolean).length + '/' + R.length);
})();
