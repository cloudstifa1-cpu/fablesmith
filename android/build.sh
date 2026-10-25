#!/usr/bin/env bash
# Builds the Android app (APK) from the web app in this repo.
# The app's code is combined, minified and scrambled before it goes in the
# APK, so the readable source only exists in this private repo.
#
# Needs: Android SDK (platform 34 + build-tools 34.0.0), JDK, and node with
# terser and javascript-obfuscator installed in $JSTOOLS/node_modules.
#
# Usage: android/build.sh [output.apk]
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
SDK="${ANDROID_HOME:-/home/claude/sdk}"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-34/android.jar"
JSTOOLS="${JSTOOLS:-/tmp/claude-0/jsbuild}"
OUT="${1:-$HERE/build/Writer.apk}"
B="$HERE/build"
KS="$HERE/writer-release.keystore"
KS_PASS="${WRITER_KS_PASS:-ravenswriter}"
export JAVA_TOOL_OPTIONS=

rm -rf "$B" && mkdir -p "$B/assets/www/icons" "$B/classes" "$B/res"

# 1. Web files: one scrambled script, minified styles, no service worker.
cat "$ROOT/db.js" "$ROOT/links.js" "$ROOT/format.js" "$ROOT/docx.js" "$ROOT/app.js" > "$B/bundle.js"
"$JSTOOLS/node_modules/.bin/terser" "$B/bundle.js" --compress --mangle --toplevel --mangle-props "regex=/^(findLinks|selectedWord|countMentions|PH_RE|PH|MIN_LEN|lookup|types|listNoteMeta|eachNote|eachChapter|bookChapters)$/" -o "$B/bundle.min.js"
"$JSTOOLS/node_modules/.bin/javascript-obfuscator" "$B/bundle.min.js" --output "$B/assets/www/app.js" \
  --compact true --string-array true --string-array-encoding base64 \
  --string-array-rotate true --string-array-shuffle true --identifier-names-generator hexadecimal \
  --rename-globals false --self-defending false --control-flow-flattening false --dead-code-injection false \
  --split-strings false --unicode-escape-sequence false --string-array-threshold 1 --seed 7 >/dev/null
python3 - "$ROOT/style.css" "$B/assets/www/style.css" <<'PY'
import re, sys
c = open(sys.argv[1]).read()
c = re.sub(r'/\*.*?\*/', '', c, flags=re.S)
c = re.sub(r'\s+', ' ', c)
c = re.sub(r'\s*([{};,>])\s*', r'\1', c)
open(sys.argv[2], 'w').write(c.strip())
PY
python3 - "$ROOT/index.html" "$B/assets/www/index.html" <<'PY'
import re, sys
h = open(sys.argv[1]).read()
h = re.sub(r'\s*<link rel="manifest"[^>]*>', '', h)
h = re.sub(r'(\s*<script src="(db|links|format|docx)\.js"></script>)', '', h)
open(sys.argv[2], 'w').write(h)
PY
cp "$ROOT/icons/icon-192.png" "$B/assets/www/icons/"
mkdir -p "$B/assets/www/fonts" && cp "$ROOT"/fonts/*.woff2 "$B/assets/www/fonts/"

# 2. Java -> dex
javac -source 8 -target 8 -bootclasspath "$JAR" -classpath "$JAR" -nowarn -Xlint:-options \
  -d "$B/classes" $(find "$HERE/src" -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$B" $(find "$B/classes" -name '*.class')

# 3. Resources + manifest + assets -> APK
"$BT/aapt2" compile --dir "$HERE/res" -o "$B/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest "$HERE/AndroidManifest.xml" -A "$B/assets" \
  -o "$B/unsigned.apk" "$B/res.zip"
(cd "$B" && zip -q -j unsigned.apk classes.dex)

# 4. Align and sign (the same key must be used for every update, or the
#    phone refuses to update and your notes would be lost on reinstall).
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias writer -keyalg RSA -keysize 2048 -validity 36500 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Raven's Immortal Art Studios" >/dev/null
fi
"$BT/zipalign" -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias writer --out "$OUT" "$B/aligned.apk"
"$BT/apksigner" verify "$OUT"
echo "Built $OUT"
