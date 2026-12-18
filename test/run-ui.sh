#!/usr/bin/env bash
# Browser UI test (Linux): needs xvfb + WebKitGTK (apt install xvfb libwebkit2gtk-4.1-0 gir1.2-webkit2-4.1 python3-gi python3-gi-cairo libgl1-mesa-dri)
cd "$(dirname "$0")/.."; export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 WEBKIT_DISABLE_COMPOSITING_MODE=1 LIBGL_ALWAYS_SOFTWARE=1
PORT=${PORT:-3130} node server.js >/tmp/ui-srv.log 2>&1 & SP=$!; sleep 1.5
timeout 150 xvfb-run -a -s "-screen 0 1280x720x24" python3 test/browser.py "http://localhost:${PORT:-3130}/" /tmp/ui-test.png 900 420 ${WAIT:-48} test/ui-test.js 6 2>&1 | tee /tmp/ui-test.log | grep -E "^.*(T\||JS ERROR)" | sed 's/^.*CONSOLE LOG //'
kill $SP 2>/dev/null; grep -c "JS ERROR" /tmp/ui-test.log | sed 's/^/browser console errors: /'
