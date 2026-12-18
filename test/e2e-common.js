window.__S = ms => new Promise(r => setTimeout(r, ms));
window.__vis = id => !document.getElementById(id).hidden;
window.__until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (f()) return true } catch (e) { } await __S(60) } return false };
window.confirm = () => true;
window.__flow = async function (who, L) {
  const S = __S, until = __until, vis = __vis;
  await until(() => vis('lob') && /\d\. /.test(document.getElementById('lpl').innerText) && document.getElementById('lpl').innerText.split('\n').filter(x => /^\d\./.test(x)).length >= 2, 40000);
  L('LOBBY ' + document.getElementById('lpl').innerText.replace(/\n/g, ' | '));
  document.getElementById('rdy').click();
  L('STARTED ' + await until(() => NET && snap, 20000) + ' idx=' + (NET && NET.idx) + ' n=' + (NET && NET.n) + ' names=' + (NET && NET.names));
  const my = NET.idx >= NET.n / 2 ? 1 : 0; await until(() => snap.ph === 'serve', 15000); L('PHASE serve srv=' + snap.srv + ' myTeam=' + my);
  const peer = 1 - NET.idx, peerX0 = snap.p[peer][0], selfX0 = snap.p[NET.idx][0];
  if (snap.srv === my) { await S(300); act('clear'); L('I_SERVE') } else { await until(() => snap.ph === 'rally', 8000); L('RALLY seen by receiver'); const j = document.getElementById('js'), b = j.getBoundingClientRect(); j.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, pointerType: 'touch', clientX: b.left + b.width / 2 + 55, clientY: b.top + b.height / 2, bubbles: true })); await S(900); j.dispatchEvent(new PointerEvent('pointerup', { pointerId: 5, bubbles: true })); L('MOVE_SELF dx_server=' + (snap.p[NET.idx][0] - selfX0).toFixed(2)) }
  await until(() => snap.p[peer][0] !== peerX0, 6000); L('PEER_X ' + peerX0 + ' -> ' + snap.p[peer][0]);
  await until(() => NET.over, 25000); L('OVER sc=' + snap.sc + ' end_visible=' + vis('end') + ' win_class=' + document.getElementById('end').classList.contains('win') + ' again_visible=' + vis('again') + ' res=' + document.getElementById('res').textContent);
  L('FINAL_SHUTTLE ' + snap.sh[0] + ',' + snap.sh[2] + ' score=' + snap.sc + ' games=' + snap.g);
  await S(400); document.getElementById('again').click(); L('REMATCH_CLICK');
  const rm = await until(() => NET && !NET.over && snap && snap.sc[0] === 0 && snap.sc[1] === 0 && snap.ph !== 'over' && vis('hud'), 20000); L('REMATCH_STARTED ' + rm + ' hud=' + vis('hud'));
};
