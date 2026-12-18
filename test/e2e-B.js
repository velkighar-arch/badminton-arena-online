(async function () {
  const L = (...a) => console.log('E2E|B|' + a.join(' ')); L('JOINED_VIA_LINK room_lobby=' + await __until(() => __vis('lob'), 20000) + ' code_shown=' + document.getElementById('lc').textContent); await __flow('B', L);
  await __until(() => snap && snap.ph === 'serve', 15000); await __S(700); L('B_DISCONNECT'); sock.disconnect(); await __S(2500); sock.connect();
  L('B_RECONNECTED resume=' + await __until(() => sock.connected && NET && snap && !__vis('conn'), 15000) + ' idx=' + NET.idx);
  const t0 = snap.mt; await __until(() => snap.mt > t0 || snap.ph === 'serve', 5000); L('B_SNAPS_LIVE');
  const fin = await __until(() => NET && NET.over, 30000); L('B_OVER_AFTER_A_LEFT=' + fin + ' res=' + document.getElementById('res').textContent + ' fin=' + document.getElementById('fin').textContent + ' again_visible=' + __vis('again')); L('DONE');
})();
