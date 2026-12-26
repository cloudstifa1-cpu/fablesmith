#!/usr/bin/env bash
# Builds the scrambled web files that go inside the Android and desktop apps.
# The readable source only exists in this private repo.
# Usage: tools/build-web.sh OUTDIR   (needs node; terser and javascript-obfuscator
# are installed into $JSTOOLS on first use)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$1"
JSTOOLS="${JSTOOLS:-$ROOT/.jstools}"
if [ ! -x "$JSTOOLS/node_modules/.bin/javascript-obfuscator" ]; then
  mkdir -p "$JSTOOLS" && (cd "$JSTOOLS" && echo '{"name":"jstools","private":true}' > package.json && npm i --no-audit --no-fund terser@5.36.0 javascript-obfuscator@4.1.1 >/dev/null)
fi
TMP="$(mktemp -d)"
PY="$(command -v python3 || command -v python)"
rm -rf "$OUT" && mkdir -p "$OUT/icons" "$OUT/fonts" "$OUT/lib"

cat "$ROOT/db.js" "$ROOT/links.js" "$ROOT/format.js" "$ROOT/docx.js" "$ROOT/books.js" "$ROOT/sync.js" "$ROOT/revise.js" "$ROOT/screenplay.js" "$ROOT/rich.js" "$ROOT/scenes.js" "$ROOT/ai.js" "$ROOT/voice.js" "$ROOT/report.js" "$ROOT/production.js" "$ROOT/covertools.js" "$ROOT/cover.js" "$ROOT/spell.js" "$ROOT/app.js" > "$TMP/bundle.js"
"$JSTOOLS/node_modules/.bin/terser" "$TMP/bundle.js" --compress --mangle --toplevel \
  --mangle-props "regex=/^(findLinks|selectedWord|countMentions|PH_RE|PH|MIN_LEN|lookup|types|listNoteMeta|eachNote|eachChapter|bookChapters)$/" \
  -o "$TMP/bundle.min.js"
"$JSTOOLS/node_modules/.bin/javascript-obfuscator" "$TMP/bundle.min.js" --output "$OUT/app.js" \
  --compact true --string-array true --string-array-encoding base64 \
  --string-array-rotate true --string-array-shuffle true --identifier-names-generator hexadecimal \
  --rename-globals false --self-defending false --control-flow-flattening false --dead-code-injection false \
  --split-strings false --unicode-escape-sequence false --string-array-threshold 1 --seed 7 >/dev/null
"$PY" - "$ROOT/style.css" "$OUT/style.css" <<'PY'
import re, sys
c = open(sys.argv[1], encoding='utf-8').read()
c = re.sub(r'/\*.*?\*/', '', c, flags=re.S)
c = re.sub(r'\s+', ' ', c)
c = re.sub(r'\s*([{};,>])\s*', r'\1', c)
open(sys.argv[2], 'w', encoding='utf-8').write(c.strip())
PY
"$PY" - "$ROOT/index.html" "$OUT/index.html" <<'PY'
import re, sys
h = open(sys.argv[1], encoding='utf-8').read()
h = re.sub(r'\s*<link rel="manifest"[^>]*>', '', h)
h = re.sub(r'\s*<script src="(db|links|format|docx|books|sync|revise|screenplay|rich|scenes|ai|voice|report|production|cover|spell)\.js"></script>', '', h)
import time
v = str(int(time.time()))
h = h.replace('href="style.css"', 'href="style.css?v=' + v + '"').replace('src="app.js"', 'src="app.js?v=' + v + '"')
open(sys.argv[2], 'w', encoding='utf-8').write(h)
PY
cp "$ROOT/icons/icon-192.png" "$ROOT/icons/icon-512.png" "$OUT/icons/"
cp "$ROOT"/fonts/*.woff2 "$OUT/fonts/"
mkdir -p "$OUT/lib" && cp "$ROOT"/lib/pdf.min.js "$ROOT"/lib/pdf.worker.min.js "$ROOT"/lib/words-en.js "$ROOT"/lib/words-en-LICENSE.txt "$OUT/lib/"
rm -rf "$TMP"
echo "Web files built in $OUT"
