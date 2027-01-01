# Scripture Run

Use Node 24. Run `npm ci` and `npm run dev` for development. Press **K** during a run without protection to force a crash in development only. Run `npm test` and `npm run build` for a production bundle. Serve `dist/` over HTTP or HTTPS from the app directory.

## Portal exports

Run `npm run build:portal` to force portal mode, even in a standalone tab. This sets `VITE_PORTAL_MODE=true` and omits the PWA manifest and worker. Zip the **contents** of `dist/` with `index.html` at the root. Serve the folder with a trailing slash or open its `index.html`. For opaque sandbox origins, the host must allow anonymous cross-origin asset requests for modules, fonts, models, textures and audio.

- Both `npm run build` and `npm run build:portal` omit APK downloads and use the compact animated rigs on every device. Install FFmpeg with MP3 encoding support to include the five playlist tracks. These builds encode the first 80 seconds at 96 kbps to cover the 75-second playback window and three-second crossfade. Without FFmpeg the compact export uses the bundled instrumental. Clear distribution rights for the music before publishing.
- Every iframe uses portal mode automatically. Installation, share actions, outbound profile links and service worker registration are suppressed. Storage restrictions make progress temporary for the current page. Blur or hiding the tab pauses an active game. Return and press Resume to continue.
- Run `node check-portal.mjs` against the built files for the sandbox test. Set `GL=1` to test WebGL or `TOP=1` to check a forced portal build outside an iframe. This local test does not submit the game to either portal.
- `npm run build:site` keeps the full models, full music and signed APK for Vercel. Use this build for Android packaging too.

## Play

Use arrows, WASD or swipes. Space jumps. Down in midair drops into a slide. P, Escape or the pause button suspends a run. Losing focus or switching tabs freezes simulation and timers until Resume.

Left and right always change lanes on the straight course.

Run straight into the first barrel to try the quiz. Tap an option or press 1–4. A correct answer clears obstacles within 25 units, starts a 1.5-second countdown and grants two seconds of protection. A wrong answer, timeout or third crash ends the run. Base score is one point per whole metre plus ten per coin. Collect 9 consecutive shekels for 2× points and 18 for 3×. A miss resets the multiplier without taking back points.

Jerusalem opens into the Red Sea crossing at 750 m. The road reaches Mount Sinai at 1,500 m and stays in torchlit twilight. The first run shows swipe tips that highlight when to move. After a pause, a three-second countdown freezes play and quiz timers.

Rolling barrels settle into their target lane before impact. Run onto a golden ramp for a 12 m flight with double-value coins. A lane change within 150 ms of a hit earns 50 points after clearing the obstacle.

Follow the glowing orbs during clear stretches. Shekel Magnet pulls in nearby coins for 8 seconds. Shield of Faith absorbs one hit within 10 seconds. The 2× Blessing doubles coins for 10 seconds, including magnetic pickups. Timers count running time only. Tune these values in `src/config.ts`.

Tap the runner's name on the menu. Swipe or use arrows to preview each character. A purchase spends banked coins and selects the runner. Quest unlocks are free and progress carries between runs on this device. All heroes share the same base speed, timing and hitboxes.

| Runner | Cost | Pursuit |
|---|---:|---|
| David | Free | Goliath |
| Samson | 500 | Philistine War Chariot & Lion |
| Daniel | 1,000 | Two Lions |
| Jonah | 1,500 | Surging Leviathan Sea Wave |
| Moses | 2,000 | Pharaoh’s Egyptian Chariots |
| Elijah | 2,500 | Ahab’s Royal Guards |
| Esther | 3,000 | Haman’s Palace Guards |
| Paul | 4,000 | Roman Centurions |
| Joshua | 3,500 | Jericho Guards |
| Deborah | 15 correct quiz answers | Sisera’s Chariots |
| Peter | 1,000 cumulative metres in the Red Sea | Storm Wave |
| Gideon | 3 Gideon Torches | Midianite Guards |

## Incoming trials

A red strip marks the threatened lane 1.2 seconds before a fiery roller arrives. Jump when the warning turns gold to earn **+75 Overcame Trial!** Sliding fails. Changing lanes or absorbing the hit with a shield gives no jump bonus. Trials reserve open road away from ramps, arches and chaser surges. Tune the warning, speed, points and spacing in `src/config.ts`.

## Faith and chaser surges

Collect 25 individual coins to fill Faith. Tap the illuminated meter, double-tap the play surface or press **F**. The gallery describes the selected power. Powers last five seconds of play, except Deborah’s six-second slowdown. Charging resumes after the power ends. Bonus payouts do not fill the meter.

Follow the coin trail to collect floating scrolls. Each awards 100 shekels and a verse. Three lifetime scrolls unlock a violet trim for the meter. Every kilometre the chaser closes in for eight seconds. Avoid the red strips and survive without tripping to earn 500 shekels. The shield can save a surge. A quiz revive cannot recover its bonus.

Quest counters use local storage under `scripture.quests`. Before deploying over an existing eight-hero Supabase project, apply `SUPABASE_HEROES.sql` to extend the leaderboard hero check. Fresh installations can use `SUPABASE_SETUP.sql` directly.

Run `URL=http://localhost:3921 node check-faith.mjs` against a Vite development server. It stages powers and a surge in an isolated browser tab.

## Audio

The first tap or keypress starts shuffled playback through two streaming channels. Songs play for 45–75 seconds before a three-second crossfade. The quiz lowers the music to 20%. Pausing, muting or switching tabs freezes playback and fades. The skip icon beside the speaker on the start and pause menus selects the next song. A paused change starts on resume.

Edit `public/audio/playlist/playlist.json` and restart Vite or rebuild. Each entry is a filename relative to the playlist folder or an object with `file` and `title`. Use `./audio/` for files outside the playlist folder. Removing the JSON file enables discovery of all MP3s in that folder. If tracks cannot play, the game tries an original procedural groove. All local audio is included in the offline cache. Only distribute recordings you have permission to share.

The speaker mutes the game. Open Settings from the menu or pause screen to toggle the trip line and hear a preview. The game uses the device's English speech synthesizer when voice files are absent or cannot be decoded. Without a compatible voice, supply recordings.

Place optional MP3s in public/audio and restart Vite or rebuild. The filenames below are detected at build time.

| File | Use |
|---|---|
| lord-help-me.mp3 | Default trip line |
| jesus.mp3 | Alternate trip line |

## Implementation

- src/session.ts owns the seven phases and pause flag. Zustand signals screen changes. The scene updates positions, counters and timer displays directly.
- src/game.ts holds the track and movement simulation. src/config.ts holds timings and score values. src/data/characters.ts defines chasers, prices and names.
- localStorage holds coins, high score, runner selection and unlocks in covenant.totals. A completed run deposits once. A purchase saves ownership and balance together. The game reads earlier saves with no roster. covenant.seen stores the remaining shuffled deck and the last ID drawn. Old lists of previously seen IDs are migrated on load.
- The 200-question deck starts with an easy question and mixes all three difficulty levels. A successful first revive moves an unseen hard question to the front when possible, then prefers medium if no hard ones remain. A hard first question includes a clue. The deck only refills when exhausted. See QUESTIONS_REVIEW.md.
- Settings saves Music and SFX volume, vibration and the choice of High or Battery Saver. High enables shadow mapping, floating-point bloom and dust. Battery Saver uses one render pass, contact shading and up to 1× resolution. Optimized Android graphics start at 0.82× and check for slow frames every 12 frames, including on the menu. The app loads the active pair of GLBs on demand and reuses scene geometry, obstacles and instanced coins.
- All art assets ship locally. See [CREDITS.md](CREDITS.md) for source links and licenses. Rebuild the human rigs with `node tools/build-runners.mjs` followed by `node tools/build-runners.mjs --compact` for mobile models and guards. Run phase advances once per 6.4 world units. Lane lean blends on the live body transform. The chaser is visible during crashes and for the two protected seconds after a revive, retreating during the last half second. To rebuild the animal, chariot and wave models, run `node tools/build-chasers.mjs` from the project root.

## Tuning a run

Edit [src/config.ts](src/config.ts) and rebuild. Times use seconds, distances use world units, FOV uses degrees and tilt uses radians.

- `startSpeed`, `acceleration` and `maxSpeed` set the pace. Keep the cap above the starting speed. Coin arcs use the same speed curve and `rise`, `height` and `fall` as the jump.
- `laneSeconds`, `laneDamping`, `swipePixels`, `buffer`, `slide` and `drop` tune input. Swipes fire after 24 CSS pixels of travel and lock until release. Lane changes take 75 ms. A jump can queue for 150 ms before landing. Swiping down in the air drops for 63 ms and starts a full slide at ground contact. After five introductory rows, `restRows` clear rows alternate with groups of `busyRows`. Spacing varies around `rowSpacing` by up to `spacingVariation`, allowing time to cross both lanes.
- `cameraHeight`, `cameraBack` and `fov` set the base view. The portrait offsets increase as the screen narrows. `fovGain` is the extra angle at full speed. Reduced motion disables bob, lean, shake, pickup and landing particles, and counter animation.

## Android

Android phones default to Optimized Mobile. Graphics in Settings switches between this mode and High (bloom), subject to device support. Both cap the pixel ratio at 1 and use compact models, flat shadows and a combined budget of 25 dust, spark and ember particles. Resolution can drop further under load. Tablets retain the high-quality materials and models. Prewarming draws hidden effects once beneath the launch cover. The score and distance update at most ten times a second. Movement and animation use a frame budget of up to 1/12 s. Collision checks still run in steps of at most 1/120 s. A stall over 150 ms advances just 1/30 s. The quiz clock runs separately. When WebGL2 is unavailable, the compatibility renderer draws the same skinned geometry at a reduced resolution with simpler lighting and no textures. Add `?safe=1` to force it. Browser saves use the same storage keys in either mode.

The production build also creates `/android.html`. This page includes the compiled game, styles and compact David and Goliath models in its HTML. Music, other runners and their pursuers still load separately. Add `?starter=1` to start with David for recovery. An Android launch error or a nine-second startup timeout switches to this page. The APK also retries here once if the Android renderer process dies. An in-game graphics failure pauses the run and switches to the software renderer. Run `URL=http://127.0.0.1:3986/ node check-recovery.mjs` against a production preview to simulate a lost game script and a failed WebGL draw. With the build served on port 3554, `BUNDLED=1 node check-android.mjs` tests it with WebGL, storage and secondary HTTP requests blocked.

## Browser checks

- `node check-trial.mjs` checks the warning, jump, bonus, 100 km simulation, local scene bounds and audio cleanup on development port 3944. Repeat with `SAFE=1` for compatibility mode.
- `node check-touch.mjs` exercises held and consecutive swipes, jumping and fast drops against the dev server on port 3553.
- `node check-speed.mjs` samples opening frame times on port 3554. Set `URL` to select a build or renderer and `LONG=1` for the first 100 metres.

Start `npm run preview -- --port 3000`. Each script uses an isolated Chromium session. Set URL for another local server or CHROMIUM_PATH for a Chromium installation outside /usr/bin/chromium.

- `LOW=1 node check.mjs` plays through revives, capture, restart, a wrong answer and timeout. Omit LOW for high quality.
- `SHARP=1 RUNNERS=David node check-poses.mjs` checks both speeds and directions, including swipes at a T, on the development server at port 3553.
- `URL=http://localhost:3922 node check-phone.mjs` checks graphics tiers and shader counts against a development server.
- `URL=http://localhost:3000 node check-android.mjs` uses Pixel 5 emulation. Set `NOGL=1` to exercise the software renderer.
- `CAPTURE=1 node check-poses.mjs` checks portrait and landscape captures. It uses the development server on port 3553.
- `node check-poses.mjs` checks all twelve pairs with controlled clock steps against a Vite **development** server on port 3553. It intercepts modules only inside the test browser.
- `node check-pace.mjs` jumps the first barrel, slides under the banner and dodges left through 60 metres.
- On a production preview at port 3554, `node check-expansion.mjs` checks all purchases, chasers and saved selections. `node check-music.mjs` checks the five-track mix, fades, pause and quiz volume.
- `node check-roster.mjs` uses a temporary 3,000-coin test balance to check purchases, selections, audio and reloads.
- `node check-controls.mjs` checks landscape navigation, insufficient funds, jump, slide and crash audio calls. Voice checks intercept speech requests. Device speech quality and real phone frame rate need a physical browser.

For on-device measurement, add `?perf=1` to the URL. The running HUD shows frames per second and the current drawing resolution multiplier, averaged over one-second intervals for frame rate.

## Install and play offline

Made by Lincoln Runatsa · [@lincolnrunatsa](https://www.instagram.com/lincolnrunatsa/)

Open the HTTPS site online once and let the game finish caching before disconnecting. Use **Install App** on the start screen when Chrome or Edge offers installation. In iOS Safari, tap **Share** and **Add to Home Screen**. The installed app and its launcher icon use the name Scripture Run.

`npm run icons` renders the square SVG in `public/icons/emblem.svg` to the root-level install icons. `npm run build` regenerates them and builds the Android page before Workbox collects assets. The production worker caches both pages, all characters, textures, music, fonts and quiz code. Updates activate automatically without forcing a page reload during play.

Serve the production build on localhost with `npm run preview -- --port 3554` and run `node check-pwa.mjs` to check installability, cached launches, audio byte ranges and installation UI. Set `URL` to test an HTTPS deployment.

## Vercel deployment

[Play Scripture Run](https://scripture-run.vercel.app/)

Vercel builds the [GitHub repository](https://github.com/lincoln-bot/scripture-run) when a push or merge updates `main`. A successful production build updates the public address above. Check the [deployment history](https://vercel.com/lincs4/scripture-run/deployments) for the commit and build logs.

Before pushing, run `npm test` and `npm run build:site`. The Vite project builds from the repository root and outputs `dist`. No environment variables are required.

After deployment, start a run, refresh a nested path and test offline after the service worker finishes caching the game.

Assets and the PWA resolve relative to the deployment directory. Browser saves and installed apps are tied to their original domain. Install again from your final domain to use that address.

## Global leaderboard and challenges

1. Open the project's Supabase SQL Editor and run [SUPABASE_SETUP.sql](SUPABASE_SETUP.sql). This creates the table, index, access policies and two public RPCs.
2. For local development, copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase Connect dialog. Use a publishable or legacy anon key. Never put a secret or service role key into Vite variables.
3. For production, add the same two variables to Vercel's Production environment and redeploy. Vite reads them at build time.
4. Finish a run, enter a nickname and open Leaderboard on a second device. With Realtime public channels enabled, a score change refreshes the open list. A 30-second refresh also covers dropped broadcasts. The client loads Supabase on demand.

Scores belong to a browser profile. Clearing site data loses this identity. The server accepts higher scores only and breaks ties by earliest submission, then row ID. The browser UUID acts as a private write token. Keep its column out of public reads and change feeds. RLS and higher-only writes do not validate gameplay. Public browser submissions are suitable for casual play, not verified competitions or prizes.

Without a connection or configuration the game keeps the highest pending result and last known standings locally. Public submission begins only after choosing a nickname. Retry happens on reconnect, next launch and opening the board. Friend links work independently of Supabase. Game Over uses the finished run's distance, Leaderboard uses the best scoring run's distance, and an unnamed player shares as Runner.

For a simulated browser check, start Vite with `VITE_SUPABASE_URL=https://board.test VITE_SUPABASE_ANON_KEY=test-public npm run dev -- --port 3812` and run `node check-leaderboard.mjs` in another terminal. This test intercepts the fake project's requests.
