# Covenant Run · Step 2

Use Node 24. Run `npm ci` and `npm run dev` for development. Press **K** while running without protection to force a crash in development only. Run `npm test` for simulation and data tests and `npm run build` for a production bundle. Serve dist over HTTP.

For the Chromium smoke test, start `npm run preview -- --port 3000`, then run `node check.mjs`. Set URL for another local server or CHROMIUM_PATH for a Chromium installation outside /usr/bin/chromium. The script plays through two successful quizzes, third-crash capture, a wrong answer and a timeout. Screenshots are written to playtest-*.png.

## Play

Use arrows, WASD or swipes. Space jumps. Down in midair drops into a slide. P, Escape or the pause icon suspends a run. Losing focus or switching tabs freezes simulation and timers until Resume.

Run straight into the first barrel to try the quiz. Tap an option or press 1–4. A correct answer clears obstacles within 25 units, starts a 1.5-second countdown and grants two seconds of protection. A wrong answer, timeout or third crash ends the run. Score is one point per whole metre plus ten per coin.

## Implementation

- src/session.ts owns the seven phases and a pause flag. Zustand signals screen changes. The scene updates positions, counters and timer displays directly. The named window events are trip, correct, wrong and caught. There is no audio yet.
- src/game.ts holds the Step 1 movement and track simulation. src/config.ts holds tunable timings and score values.
- localStorage stores combined coins and high score in covenant.totals once on game over. covenant.seen stores question IDs as soon as questions appear, so abandoning a run keeps its questions marked seen.
- The 40-question pool cycles as a whole. First attempts prefer easy questions. If they run out, the first attempt receives a book and initial-letter clue on a remaining hard question. Second attempts draw hard questions without clues. See QUESTIONS_REVIEW.md.
- David, Goliath, motions and scenery are placeholders. Final assets, sound, other characters and device performance work are deferred.
