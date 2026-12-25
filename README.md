# Covenant Run

Step 1 playtest. Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm test` for the simulation checks and `npm run build` for a production bundle. Serve dist over HTTP.

Use arrows or WASD. Space jumps or starts a run. P or Escape pauses and resumes. Swipe anywhere during play. Down in the air drops into a slide.

The first five rows repeat for testing. Stay centered, jump around 18 m, slide around 36 m, then move left before 56 m. Jump the cart and slide through the low arch. Later rows vary. A crash stops the simulation until retry. Totals reset on retry.

Movement, hitboxes, speed, camera and spacing live in src/config.ts. The simulation in src/game.ts is independent of React. Zustand controls screen changes. Course animates the scene and updates counters directly. The temporary hero and props are built in src/models.ts.

For a Chromium smoke test start npm run preview on port 4173, then run node check.mjs. Set CHROMIUM_PATH if Chromium is installed outside /usr/bin/chromium.
