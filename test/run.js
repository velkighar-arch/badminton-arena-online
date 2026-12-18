const { spawn } = require('child_process'); const env = { ...process.env, PORT: '3111', RESUME_MS: '30000' };
const srv = spawn('node', ['server.js'], { env, stdio: 'inherit' });
setTimeout(() => { const t = spawn('node', ['test/bots.js'], { env, stdio: 'inherit' }); t.on('exit', c => { srv.kill(); process.exit(c) }) }, 800);
