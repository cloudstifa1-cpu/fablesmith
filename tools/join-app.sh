#!/usr/bin/env bash
# app.js is built from the parts in app/ (joined in name order). Edit a part, then run this.
# The parts are pieces of one function, so only the joined app.js is valid JavaScript;
# this script checks it before writing.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp --suffix=.js)"
cat "$ROOT"/app/*.js > "$TMP"
node --check "$TMP" || { rm -f "$TMP"; echo "Not saved: the joined app.js has a JavaScript error (above)." >&2; exit 1; }
mv "$TMP" "$ROOT/app.js" && chmod 644 "$ROOT/app.js"
echo "app.js rebuilt from $(ls "$ROOT"/app/*.js | wc -l) parts ($(wc -l < "$ROOT/app.js") lines)"
