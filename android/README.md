# Scripture Run for Android

The APK uses a portrait, hardware-accelerated Android WebView with a local copy of the Vite production build. It requires Android 8.0 or later and a current Android System WebView. The game intercepts requests for its own domain to serve signed assets, including the audio tracks. It removes service worker registration during packaging so a web deployment cannot replace installed assets. Public share links keep the Vercel address. Supabase reads and score submissions use the existing online and offline queue logic.

Browser saves and app saves are separate. Install updates over the current APK to keep the app's local data. Changing the application ID, losing the signing key or uninstalling the app can prevent this.

## Building a signed update

1. Increase the version code and version name in AndroidManifest.xml. Keep the application ID and signing key unchanged.
2. From the repo root, run npm ci and npm run build:site with the production VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set. Use the public anon key only. If changing projects, update the Supabase allowlist in RunnerActivity.java and the production URL check in build.sh.
3. Export ANDROID_JAR pointing to the API 35 android.jar and BUILD_TOOLS pointing to the Android SDK build-tools 35.0.0 directory. Use JDK 17 or 21, Python 3, zip and Bash. ECJ_JAR can optionally point to Eclipse compiler 3.39.
4. Set KEYSTORE to the private PKCS12 file and KEY_PASSWORD_FILE to its password file. Use the same password for the private key. Keep both outside source control and back them up securely.
5. Run `android/build.sh /absolute/path/Scripture-Run.apk`. The script verifies the signature and ZIP alignment. Keep the APK out of the PWA's public directory.
6. Test a fresh install in airplane mode, an offline run, a quiz and a named score. Reconnect and verify the leaderboard. Check audio, haptics, sharing, back navigation, backgrounding and relaunch on a real phone.
