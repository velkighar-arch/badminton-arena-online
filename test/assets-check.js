// Verifies every local file referenced by the page, service worker and manifest is actually served (HTTP 200, non-empty).
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path'); const PORT = process.env.PORT || 3190, root = path.join(__dirname, '..');
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT }, stdio: 'ignore' });
const get = u => new Promise(res => http.get('http://localhost:' + PORT + '/' + u.replace(/^\//, ''), r => { let n = 0; r.on('data', d => n += d.length); r.on('end', () => res({ u, code: r.statusCode, n })) }).on('error', () => res({ u, code: 0, n: 0 })));
setTimeout(async () => {
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8'), mf = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
  const set = new Set(['/', 'game.js', 'sw.js', 'manifest.webmanifest', 'socket.io/socket.io.js', 'health']);
  for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) if (!/^(https?:|data:|\/\/)/.test(m[1])) set.add(m[1]);
  for (const m of sw.matchAll(/'([^']+\.(?:js|glb|jpg|png|webmanifest))'/g)) set.add(m[1]); mf.icons.forEach(i => set.add(i.src));
  for (const m of fs.readFileSync(path.join(root, 'public/chars.js'), 'utf8').matchAll(/'([a-z]+\.glb)'/g)) set.add('assets/' + m[1]);
  let bad = 0; for (const u of set) { const r = await get(u); const ok = r.code === 200 && r.n > 0; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + u + ' -> ' + r.code + ' (' + r.n + ' bytes)') }
  console.log(bad ? '\n' + bad + ' MISSING/EMPTY FILES' : '\nALL ' + set.size + ' REFERENCED FILES SERVED'); srv.kill(); process.exit(bad ? 1 : 0);
}, 1500);
