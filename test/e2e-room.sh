#!/usr/bin/env bash
# Two real browser instances: A creates a friend room, B joins through the invite link.  Server runs with FAST_TEST=1 (first point wins).
cd "$(dirname "$0")/.."; export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 WEBKIT_DISABLE_COMPOSITING_MODE=1 LIBGL_ALWAYS_SOFTWARE=1
PORT=3140 FAST_TEST=1 node server.js >/tmp/e2e-srv.log 2>&1 & SP=$!; sleep 1.5
cat test/e2e-common.js test/e2e-A.js > /tmp/e2e-A-full.js; cat test/e2e-common.js test/e2e-B.js > /tmp/e2e-B-full.js
(timeout 170 xvfb-run -a -s "-screen 0 1280x720x24" python3 test/browser.py "http://localhost:3140/" /tmp/e2eA.png 900 420 110 /tmp/e2e-A-full.js 4 > /tmp/e2eA.log 2>&1 &)
for i in $(seq 1 60); do CODE=$(grep -o "CODE=[A-Z0-9]*" /tmp/e2eA.log | head -1 | cut -d= -f2); [ -n "$CODE" ] && break; sleep 0.5; done
echo "room code from A: $CODE"
(timeout 170 xvfb-run -a -s "-screen 0 1280x720x24" python3 test/browser.py "http://localhost:3140/?room=$CODE" /tmp/e2eB.png 900 420 100 /tmp/e2e-B-full.js 4 > /tmp/e2eB.log 2>&1 &)
for i in $(seq 1 200); do grep -q "E2E|B|DONE" /tmp/e2eB.log 2>/dev/null && grep -q "E2E|A|DONE" /tmp/e2eA.log 2>/dev/null && break; sleep 1; done
grep -h "E2E|" /tmp/e2eA.log /tmp/e2eB.log | sed 's/^.*CONSOLE LOG //' | sort -t'|' -k2,2 -s
echo "console errors A: $(grep -c 'JS ERROR' /tmp/e2eA.log)  B: $(grep -c 'JS ERROR' /tmp/e2eB.log)"; grep -h "JS ERROR" /tmp/e2eA.log /tmp/e2eB.log | head -3
kill $SP 2>/dev/null; pkill -f "browser.py" 2>/dev/null; true
