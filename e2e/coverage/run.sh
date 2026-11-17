#!/bin/sh
# Builds the UI coverage map: runs the e2e suite with the recorder on, captures
# the exploded viewer, renders e2e/coverage/out/ui-coverage.html.
#
#   sh e2e/coverage/run.sh            # whole suite (≈ the energy of one full e2e run)
#   sh e2e/coverage/run.sh T4 T35     # selected specs only
#   SKIP_TESTS=1 sh e2e/coverage/run.sh   # re-capture and re-render, keep the last test data
#
# Uses the `ng serve --port 4300` of e2e/run-local.sh (the capture needs the
# dev-only /e2e/viewer route) and starts one if nothing answers on that port.
# The server keeps running afterwards, so the next run starts at once.
# PROJECT picks the Playwright project (default chrome-147).
DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$DIR/../.."
BASE=${E2E_BASE_URL:-http://localhost:4300}
SERVER_LOG="$ROOT/e2e/test-results/ng-serve-4300.log"
cd "$ROOT" || exit 1

# Without a running server, Playwright's own webServer would start `npm run ts`,
# which serves on port 4200, and then wait 5 minutes for port 4300 in vain.
if ! curl -s -o /dev/null "$BASE/"; then
  if [ "$BASE" != "http://localhost:4300" ]; then
    echo "No server answers at $BASE." >&2
    exit 1
  fi
  echo "Starting ng serve --port 4300 (log: $SERVER_LOG) ..."
  mkdir -p "$(dirname "$SERVER_LOG")"
  # < /dev/null: the server must not hold on to this script's input
  nohup npx ng serve --port 4300 > "$SERVER_LOG" 2>&1 < /dev/null &
  for i in $(seq 1 150); do
    curl -s -o /dev/null "$BASE/" && break
    sleep 2
  done
  if ! curl -s -o /dev/null "$BASE/"; then
    echo "ng serve didn't answer on port 4300 within 5 minutes, see $SERVER_LOG" >&2
    exit 1
  fi
fi

if [ -z "$SKIP_TESTS" ]; then
  E2E_UI_COVERAGE=1 E2E_BASE_URL="$BASE" npx playwright test --config=e2e/playwright.config.ts \
    --project="${PROJECT:-chrome-147}" --retries=0 \
    --reporter=dot,./e2e/coverage/ui-coverage-reporter.ts "$@"
fi
node e2e/coverage/capture-anatomy.mjs "$BASE" && node e2e/coverage/render.mjs
