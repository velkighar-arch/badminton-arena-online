(async function () {
  const L = (...a) => console.log('E2E|A|' + a.join(' ')); document.getElementById('nick').value = 'AliceA';
  document.getElementById('c1').click(); let code = ''; await __until(() => /^[A-Z2-9]{5}$/.test(document.getElementById('lc').textContent) && (code = document.getElementById('lc').textContent), 15000); L('CODE=' + code);
  L('INVITE_LINK=' + location.origin + location.pathname + '?room=' + code); await __flow('A', L);
  await __until(() => snap && snap.ph === 'serve', 15000);
  const seen = await __until(() => __vis('conn') && /হারিয়েছে/.test(document.getElementById('conn').textContent), 25000); L('PAUSE_BANNER_SEEN=' + seen);
  const back = await __until(() => !__vis('conn'), 25000); L('RESUME_BANNER_GONE=' + back); await __S(500); L('SNAPSHOTS_CONTINUE=' + await __until(() => snap && snap.mt >= 0, 3000));
  document.getElementById('pm').click(); document.getElementById('pleave').click(); L('A_LEFT menu=' + __vis('menu')); await __S(1500); L('DONE');
})();
