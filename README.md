# Covenant Run

Use Node 24. Run `npm ci` and `npm run dev` for development. Press **K** during a run without protection to force a crash in development only. Run `npm test` and `npm run build` for a production bundle. Serve dist over HTTP from the site root.

## Play

Use arrows, WASD or swipes. Space jumps. Down in midair drops into a slide. P, Escape or the pause button suspends a run. Losing focus or switching tabs freezes simulation and timers until Resume.

Left and right always change lanes on the straight course.

Run straight into the first barrel to try the quiz. Tap an option or press 1–4. A correct answer clears obstacles within 25 units, starts a 1.5-second countdown and grants two seconds of protection. A wrong answer, timeout or third crash ends the run. Score is one point per whole metre plus ten per coin.

Tap the runner's name on the menu. Swipe or use arrows to preview each character. Unlocking a runner immediately spends banked coins and selects them. Returning to an unlocked runner is free. Each character has identical speed, timing and hitboxes.

| Runner | Cost | Pursuit |
|---|---:|---|
| David | Free | Goliath |
| Samson | 500 | Philistine chariot |
| Daniel | 1,000 | Lions |
| Jonah | 1,500 | Giant wave |

## Audio

The first tap or keypress starts the supplied music loop. Pausing or muting preserves playback position. The track quiets during the quiz and returns to normal as running resumes. The speaker mutes the game. Open Settings from the menu or pause screen to toggle the trip line and hear a preview. The game uses the device's English speech synthesizer when voice files are absent or cannot be decoded. Without a compatible voice, supply recordings.

Place optional MP3s in public/audio and restart Vite or rebuild. The filenames below are detected at build time.

| File | Use |
|---|---|
| music.mp3 | Supplied background track with gospel.mp3 as fallback |
| lord-help-me.mp3 | Default trip line |
| jesus.mp3 | Alternate trip line |

## Implementation

- src/session.ts owns the seven phases and pause flag. Zustand signals screen changes. The scene updates positions, counters and timer displays directly.
- src/game.ts holds the track and movement simulation. src/config.ts holds timings and score values. src/roster.ts defines chasers, prices and names.
- localStorage holds coins, high score, runner selection and unlocks in covenant.totals. A completed run deposits once. A purchase saves ownership and balance together. The game reads earlier saves with no roster. covenant.seen stores question IDs as soon as questions appear.
- The 40-question pool cycles as a whole. First attempts prefer easy questions. If those run out, the first attempt gets a book and initial-letter clue on a remaining hard question. Second attempts draw hard questions without clues. See QUESTIONS_REVIEW.md.
- Settings offers High and Low. High enables shadow mapping, floating-point bloom and dust. Low uses one render pass, contact shading and up to 1× resolution. Resolution adapts to frame times every 90 running frames. The app loads the active pair of GLBs on demand and reuses scene geometry, obstacles and instanced coins.
- All art assets ship locally. See [CREDITS.md](CREDITS.md) for source links and licenses. Rebuild the human rigs with `node tools/build-runners.mjs`. Run phase advances once per 6.4 world units. Lane lean blends on the live body transform. The chaser is visible during crashes and for the two protected seconds after a revive, retreating during the last half second. To rebuild the animal, chariot and wave models, run `node tools/build-chasers.mjs` from the project root.

## Tuning a run

Edit [src/config.ts](src/config.ts) and rebuild. Times use seconds, distances use world units, FOV uses degrees and tilt uses radians.

- `startSpeed`, `acceleration` and `maxSpeed` set the pace. Keep the cap above the starting speed. Coin arcs use the same speed curve and `rise`, `height` and `fall` as the jump.
- `laneSeconds`, `swipePixels`, `buffer`, `slide` and `drop` tune input. Swipes fire after 24 CSS pixels of travel and lock until release. Lane changes take 75 ms. A jump can queue for 150 ms before landing. Swiping down in the air drops for 63 ms and starts a full slide at ground contact. After five introductory rows, `restRows` clear rows alternate with groups of `busyRows`. Spacing varies around `rowSpacing` by up to `spacingVariation`, allowing time to cross both lanes.
- `cameraHeight`, `cameraBack` and `fov` set the base view. The portrait offsets increase as the screen narrows. `fovGain` is the extra angle at full speed. Reduced motion disables bob, lean, shake, pickup and landing particles, and counter animation.

## Android

Android caps rendering at 1.25× CSS resolution, starts low at 0.72× and adjusts to measured frame time. The simulation advances by at most 50 ms per frame, with a separate real-time quiz clock. Android defaults to low quality and streams music. When WebGL2 is unavailable, the compatibility renderer draws the same skinned geometry at a reduced resolution with simpler lighting and no textures. Add `?safe=1` to force it. Browser saves use the same storage keys in either mode.

The production build also creates `/android.html`. This page includes the compiled game, styles and compact David and Goliath models in its HTML. Music, other runners and their pursuers still load separately. Add `?starter=1` to start with David for recovery. A regular Android launch that stalls for 14 seconds switches to this page. With the build served on port 3554, `BUNDLED=1 node check-android.mjs` tests it with WebGL, storage and secondary HTTP requests blocked.

## Browser checks

- `node check-touch.mjs` exercises held and consecutive swipes, jumping and fast drops against the dev server on port 3553.
- `node check-speed.mjs` samples opening frame times on port 3554. Set `URL` to select a build or renderer and `LONG=1` for the first 100 metres.

Start `npm run preview -- --port 3000`. Each script uses an isolated Chromium session. Set URL for another local server or CHROMIUM_PATH for a Chromium installation outside /usr/bin/chromium.

- `LOW=1 node check.mjs` plays through revives, capture, restart, a wrong answer and timeout. Omit LOW for high quality.
- `SHARP=1 RUNNERS=David node check-poses.mjs` checks both speeds and directions, including swipes at a T, on the development server at port 3553.
- `URL=http://localhost:3000 node check-android.mjs` uses Pixel 5 emulation. Set `NOGL=1` to exercise the software renderer.
- `CAPTURE=1 node check-poses.mjs` checks portrait and landscape captures. It uses the development server on port 3553.
- `node check-poses.mjs` checks the four pairs with controlled clock steps against a Vite **development** server on port 3553. It intercepts modules only inside the test browser.
- `node check-pace.mjs` jumps the first barrel, slides under the banner and dodges left through 60 metres.
- `node check-roster.mjs` uses a temporary 3,000-coin test balance to check purchases, selections, audio and reloads.
- `node check-controls.mjs` checks landscape navigation, insufficient funds, jump, slide and crash audio calls. Voice checks intercept speech requests. Device speech quality and real phone frame rate need a physical browser.

For on-device measurement, add `?perf=1` to the URL. The running HUD shows frames per second and the current drawing resolution multiplier, averaged over one-second intervals for frame rate.

## Install and play offline

Made by Lincoln Runatsa · [@lincolnrunatsa](https://www.instagram.com/lincolnrunatsa/)

Open the HTTPS site online once and let the game finish caching before disconnecting. Use **Install App** on the start screen when Chrome or Edge offers installation. In iOS Safari, tap **Share** and **Add to Home Screen**. The installed title is Covenant Run and compact launchers may show Scripture Run.

`npm run icons` renders the square SVG in `public/icons/emblem.svg` to the root-level install icons. `npm run build` regenerates them and builds the Android page before Workbox collects assets. The production worker caches both pages, all characters, textures, music, fonts and quiz code. Updates activate automatically without forcing a page reload during play.

Serve the production build on localhost with `npm run preview -- --port 3554` and run `node check-pwa.mjs` to check installability, cached launches, audio byte ranges and installation UI. Set `URL` to test an HTTPS deployment.

## Vercel deployment

[Play Scripture Run](https://scripture-run.vercel.app/)

Vercel builds the [GitHub repository](https://github.com/lincoln-bot/scripture-run) when a push or merge updates `main`. A successful production build updates the public address above. Check the [deployment history](https://vercel.com/lincs4/scripture-run/deployments) for the commit and build logs.

Before pushing, run `npm test` and `npm run build`. The Vite project builds from the repository root and outputs `dist`. No environment variables are required.

After deployment, start a run, refresh a nested path and test offline after the service worker finishes caching the game.

Assets and the PWA are served at the origin root. Browser saves and installed apps are tied to their original domain. Install again from your final domain to use that address.
