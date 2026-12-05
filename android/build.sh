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
JSTOOLS="${JSTOOLS:-$ROOT/.jstools}"
OUT="${1:-$HERE/build/Writer.apk}"
B="$HERE/build"
KS="$HERE/writer-release.keystore"
KS_PASS="${WRITER_KS_PASS:-ravenswriter}"
export JAVA_TOOL_OPTIONS=

rm -rf "$B" && mkdir -p "$B/assets" "$B/classes" "$B/res"

# 1. Web files: combined, minified and scrambled (shared with the desktop app).
JSTOOLS="$JSTOOLS" bash "$ROOT/tools/build-web.sh" "$B/assets/www"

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
# The key can also come from GitHub's locked storage (secrets WRITER_KEYSTORE_B64 and WRITER_KS_PASS);
# when they're set, they are used instead of the file in the repo.
if [ -n "${WRITER_KEYSTORE_B64:-}" ]; then
  KS="$B/release.keystore"; printf '%s' "$WRITER_KEYSTORE_B64" | base64 -d > "$KS"
fi
# Never make a new key on GitHub's builder: a new key means every phone refuses the update.
if [ ! -f "$KS" ] && [ -n "${GITHUB_ACTIONS:-}" ]; then
  echo "The signing key is missing. Stopping, so phones don't get an APK they can't update to." >&2; exit 1
fi
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias writer -keyalg RSA -keysize 2048 -validity 36500 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Raven's Immortal Art Studios" >/dev/null
fi
"$BT/zipalign" -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias writer --out "$OUT" "$B/aligned.apk"
"$BT/apksigner" verify "$OUT"
echo "Built $OUT"
