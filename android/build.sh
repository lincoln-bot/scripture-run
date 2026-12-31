#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?Specify API 35 android.jar}"
: "${BUILD_TOOLS:?Specify Android build-tools 35.0.0 directory}"
: "${KEYSTORE:?Specify release keystore}"
: "${KEY_PASSWORD_FILE:?Specify path to keystore password file}"
output=${1:-"$PWD/dist/Scripture-Run.apk"}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{classes,dex,res/drawable-nodpi,res/mipmap-xxxhdpi,assets/game}
cp -r android/res/. "$work/res/"
cp public/icon-maskable-512.png "$work/res/drawable-nodpi/sunset.png"
cp public/icon-192.png "$work/res/mipmap-xxxhdpi/launcher.png"
cp -r dist/{*.html,assets,art,audio,models,portraits,icons,*.png,*.svg,*.webmanifest,*.txt} "$work/assets/game/"
cp android/share.js "$work/assets/game/"
python3 - "$work/assets/game" <<'PY'
import sys,re,pathlib
root=pathlib.Path(sys.argv[1])
bundle=next((root/'assets').glob('index-*.js')).read_text()
assert 'https://qghcvtpfifvgfuwmajrn.supabase.co' in bundle, 'Build with production Supabase settings first'
for html in root.glob('*.html'):
    code=re.sub(r'<script id="vite-plugin-pwa:inline-sw">.*?</script>', '',html.read_text(),flags=re.S)
    code=code.replace('<head>', '<head><script>window.scriptureAndroid=true</script><script src="./share.js"></script>')
    # The recovery page inlines the entire bundle, including the guarded registration.
    assert 'window.scriptureAndroid=true' in code and 'vite-plugin-pwa:inline-sw' not in code
    html.write_text(code)
PY
if [[ -n ${ECJ_JAR:-} ]]; then
  java -jar "$ECJ_JAR" -8 -proc:none -bootclasspath "$ANDROID_JAR" -d "$work/classes" android/java/*.java
else
  javac -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$work/classes" android/java/*.java
fi
"$BUILD_TOOLS/d8" --min-api 26 --release --lib "$ANDROID_JAR" --output "$work/dex" $(find "$work/classes" -name '*.class')
"$BUILD_TOOLS/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$BUILD_TOOLS/aapt2" link -o "$work/app.apk" --manifest android/AndroidManifest.xml -I "$ANDROID_JAR" "$work/res.zip"
(cd "$work" && zip -q -r -0 app.apk assets/game/audio -i '*.mp3' && zip -q -r -6 app.apk assets -x '*.mp3' && cd dex && zip -q -0 ../app.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$KEY_PASSWORD_FILE" --v4-signing-enabled false --out "$output" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$output"
"$BUILD_TOOLS/zipalign" -c 4 "$output"
