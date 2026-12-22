const { spawn } = require('child_process'); const env = { ...process.env, PORT: '3112' };
const srv = spawn('node', ['server.js'], { env, stdio: 'inherit' });
setTimeout(() => { const t = spawn('node', ['test/chat.js'], { env, stdio: 'inherit' }); t.on('exit', c => { srv.kill(); process.exit(c) }) }, 800);
