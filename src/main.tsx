import React, { useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { create } from "zustand";
import * as T from "three";
import { config as c } from "./config";
import { kinds, type Action } from "./game";
import { goliath, david, town, road, coin, obstacle } from "./models";
import "@fontsource/cinzel/latin-900.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import { Session } from "./session";
const useGame = create(() => ({ revision: 0 }));
const game = new Session(
  {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  },
  (name) => window.dispatchEvent(new Event(name)),
  () => useGame.setState((s) => ({ revision: s.revision + 1 })),
);
let previous = performance.now();
function pause(value: boolean) {
  previous = performance.now();
  game.pause(value);
}
// Account for the fraction of a frame since the clock last rendered.
function answer(index: number) {
  if (game.paused || game.phase !== "quiz" || game.selected !== null) return;
  const now = performance.now();
  game.advance((now - previous) / 1000);
  previous = now;
  game.answer(index);
}
function world() {
  const scene = new T.Group();
  const hero = david(),
    tiles = road(),
    houses = town();
  const roads = Array.from({ length: 5 }, () => tiles.clone()),
    towns = [houses, houses.clone(), houses.clone()];
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 20),
    new T.MeshBasicMaterial({
      color: "#632f32",
      transparent: true,
      opacity: 0.41,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.54, 0.32, 1);
  const blocks = kinds.map(obstacle),
    token = coin();
  const giant = goliath();
  scene.add(giant.body);
  const rows = game.run.rows.map(() => {
    const group = new T.Group();
    const props = [0, 1, 2].map((i) =>
      blocks.map((m) => {
        const a = m.clone();
        a.position.x = (i - 1) * c.lane;
        group.add(a);
        return a;
      }),
    );
    const coins = Array.from({ length: 6 }, () => token.clone());
    group.add(...coins);
    scene.add(group);
    return { group, props, coins };
  });
  scene.add(hero.body, shadow, ...roads, ...towns);
  return { scene, giant, hero, shadow, roads, towns, rows };
}
function Course() {
  const { scene, giant, hero, shadow, roads, towns, rows } = useMemo(world, []);
  const cam = useRef<T.PerspectiveCamera>(null!);
  useFrame(({ size }) => {
    const now = performance.now();
    const elapsed = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (document.hidden || game.paused) return;
    const dt = Math.min(0.1, elapsed);
    game.advance(game.active ? dt : elapsed);
    const { run, phase, remaining, selected } = game;
    const active = game.active;
    const d = run.distance,
      time = d * 0.11;
    const camera = cam.current;
    const portrait = Math.max(
      0,
      Math.min(1, (0.85 - size.width / size.height) * 2.4),
    );
    camera.fov =
      c.fov +
      portrait * 10 +
      (c.fovGain * (run.speed - c.startSpeed)) / (c.maxSpeed - c.startSpeed);
    camera.position.x =
      d === 0
        ? 0
        : T.MathUtils.damp(
            camera.position.x,
            run.x * c.follow,
            c.followRate,
            active ? dt : 0,
          );
    camera.position.y = c.cameraHeight + portrait * 0.68 + run.y * 0.09;
    camera.position.z = c.cameraBack + portrait * 0.88;
    camera.rotation.x = -c.pitch;
    camera.updateProjectionMatrix();
    roads.forEach((m, i) => (m.position.z = (d % 24) + 12 - i * 24));
    towns.forEach((m, i) => (m.position.z = (d % 48) + 12 - i * 48));
    rows.forEach(({ group, props, coins }, i) => {
      const row = run.rows[i];
      group.position.z = d - row.z;
      group.visible = group.position.z > -69;
      props.forEach((lane, j) =>
        lane.forEach((m, k) => (m.visible = row.blocks[j] === kinds[k])),
      );
      coins.forEach((m, j) => {
        m.visible = !(row.coins & (1 << j));
        m.position.set(
          (row.trail - 1) * c.lane,
          0.63 + 0.065 * Math.sin(time * 3 + j),
          5 + j * 1.85,
        );
        m.rotation.y = time * 3.4 + j * 0.36;
      });
    });
    const { body, limbs, scarf } = hero;
    const stride = phase === "menu" ? 0 : Math.sin(d * 1.55),
      low = run.slide > 0;
    body.position.set(
      run.x,
      run.y + (low ? 0.26 : 0.055 * Math.abs(stride)),
      0,
    );
    body.rotation.set(
      low ? -1.22 : run.hit ? 0.37 : -0.09,
      0,
      -(run.lane * c.lane - run.x) * 0.14,
    );
    body.scale.y = low ? 0.78 : 1;
    limbs.forEach(
      (l, i) =>
        (l.rotation.x =
          (i === 0 || i === 3 ? 1 : -1) *
          (low ? 0.14 : run.y > 0 ? 0.83 : stride * 0.69)),
    );
    scarf.rotation.x = Math.sin(time * 7) * 0.24;
    scarf.rotation.y = active ? 0.77 : 0.26;

    shadow.position.set(run.x, 0.037, 0);
    const stumble = phase === "stumbling" ? 1 - remaining / c.stumble : 0;
    const caught = phase === "caught" ? 1 - remaining / c.caught : 0;
    const approach =
      phase === "stumbling"
        ? stumble
        : phase === "quiz"
          ? game.saved
            ? remaining / c.feedback
            : 1
          : phase === "caught"
            ? game.revives >= c.maxRevives
              ? caught
              : 1
            : 0;
    if (stumble || caught) {
      body.rotation.x = -0.09 - stumble * 0.85 - caught * 0.62;
      body.rotation.z = 0.23 * Math.sin(stumble * 9) + caught * 0.35;
      limbs[1].rotation.x = limbs[3].rotation.x = stumble * 1.6 + caught * 2;
    }
    giant.body.visible = phase !== "menu" && phase !== "gameOver";
    const scale = 0.8 - portrait * 0.17;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const gap =
      (camera.position.y - scale * 2.68) /
      Math.tan(c.pitch + Math.atan(0.65 * tan));
    const chase = d * 1.24 + approach * 7 + caught * 4;
    giant.body.scale.setScalar(T.MathUtils.lerp(scale, 1, approach));
    giant.body.position.set(
      T.MathUtils.lerp(
        camera.position.x -
          Math.min(1.65, ((gap * tan * size.width) / size.height) * 0.52) +
          run.x * 0.06,
        run.x * 0.73 - 0.36,
        approach,
      ),
      Math.abs(Math.sin(chase)) * 0.058,
      T.MathUtils.lerp(camera.position.z - gap, 1.05, approach),
    );
    giant.body.rotation.y = -0.18;
    giant.arms.forEach(
      (arm, i) =>
        (arm.rotation.x = caught
          ? 1.65 * caught
          : Math.sin(chase) * (i ? 1 : -1) * 0.85),
    );
    if (phase === "caught" && game.revives < c.maxRevives)
      giant.body.position.z = 1.05 - caught * 0.52;
    const bar = document.getElementById("bar");
    if (bar && selected === null)
      bar.style.transform = "scaleX(" + remaining / c.quiz + ")";
    const shield = document.getElementById("shield");
    if (shield) shield.hidden = run.shield <= 0;
    for (const [id, val] of [
      ["distance", Math.floor(d)],
      ["coins", phase === "menu" ? game.bank : run.coins],
      ["score", game.score],
      ["seconds", Math.ceil(remaining)],
      ["count", Math.ceil((3 * remaining) / c.countdown)],
    ] as const) {
      const el = document.getElementById(id);
      if (el && el.textContent !== String(val)) el.textContent = String(val);
    }
  });
  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault near={0.08} far={95} />
      <fog attach="fog" args={["#ffc397", 9, 64]} />
      <hemisphereLight args={["#fff2df", "#ffc7bd", 1.68]} />
      <directionalLight
        position={[-5, 8, -4]}
        color="#ffde98"
        intensity={2.35}
      />
      <primitive object={scene} />
    </>
  );
}
const actions: Record<string, Action> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "jump",
  Space: "jump",
  KeyW: "jump",
  KeyS: "slide",
  ArrowDown: "slide",
};
function App() {
  useGame();
  const { phase, paused, question: q, selected, run } = game;
  const ready = phase === "menu",
    playing = game.active;
  const touch = useRef<number[] | null>(null);
  useEffect(() => {
    touch.current = null;
  }, [phase, paused]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.repeat) return;
      if (game.paused) {
        if (["Escape", "KeyP", "Space", "Enter"].includes(e.code)) {
          e.preventDefault();
          pause(false);
        }
        return;
      }
      if (game.phase === "quiz") {
        if (/^[1-4]$/.test(e.key)) answer(Number(e.key) - 1);
        return;
      }
      if ((e.code === "Escape" || e.code === "KeyP") && game.active) {
        pause(true);
        return;
      }
      if (
        (e.code === "Space" || e.code === "Enter") &&
        (game.phase === "menu" || game.phase === "gameOver") &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        game.start();
        return;
      }
      if (import.meta.env.DEV && e.code === "KeyK" && game.active) {
        previous = performance.now();
        game.crash();
      }
      if (actions[e.code] && game.active) {
        e.preventDefault();
        game.input(actions[e.code]);
      }
    }
    function blur() {
      pause(true);
    }
    function visibility() {
      if (document.hidden) blur();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", key);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", blur);
    };
  }, []);

  return (
    <main
      style={{ touchAction: playing ? "none" : "pan-y" }}
      data-phase={phase}
      className="fixed inset-0 overflow-hidden select-none"
      onPointerDown={(e) => {
        if (playing) touch.current = [e.clientX, e.clientY];
      }}
      onPointerMove={(e) => {
        if (!playing || !touch.current) return;
        const x = e.clientX - touch.current[0],
          y = e.clientY - touch.current[1];
        if (Math.max(Math.abs(x), Math.abs(y)) < c.swipePixels) return;
        game.input(
          Math.abs(x) > Math.abs(y)
            ? x > 0
              ? "right"
              : "left"
            : y > 0
              ? "slide"
              : "jump",
        );
        touch.current = null;
      }}
      onPointerUp={() => (touch.current = null)}
      onPointerCancel={() => (touch.current = null)}
    >
      <div className="sky" />
      <Canvas dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }}>
        <Course />
      </Canvas>
      <header className="absolute flex items-center gap-2">
        <div className="stat">
          <i /> <span id="coins">0</span>
        </div>
        <div className="stat">
          <span id="distance">0</span> m
        </div>

        {playing && (
          <>
            <div className="stat">
              <span id="score">{game.score}</span> pts
            </div>
            <button
              aria-label="Pause"
              className="pause ml-auto"
              onClick={() => pause(true)}
            >
              <svg
                className="mx-auto"
                width="16"
                height="20"
                viewBox="0 0 16 20"
                fill="currentColor"
              >
                <path d="M1 1h5v18H1zM10 1h5v18h-5z" />
              </svg>
            </button>
          </>
        )}
      </header>
      {playing && (
        <div id="shield" hidden={run.shield <= 0} className="notice">
          ✦ Protected ✦
        </div>
      )}
      {paused || ready ? (
        <section className="absolute inset-0 pointer-events-none text-center">
          <div className="title">
            <div className="ornament">
              <span>✦</span>
            </div>
            <h1>{ready ? "Covenant Run" : "Paused"}</h1>
            <div className="sub">{ready ? "David" : "Run on hold"}</div>
          </div>
          <footer className="absolute w-full">
            <button
              className="start pointer-events-auto"
              onClick={() => (ready ? game.start() : pause(false))}
            >
              <span>
                <svg width="20" height="22" viewBox="0 0 20 22">
                  <path d="M2 1L19 11L2 21Z" fill="currentColor" />
                </svg>
                {ready ? "Start run" : "Resume"}
              </span>
            </button>
            <div className="keys flex justify-center items-center gap-6">
              <div>
                <kbd>←</kbd>
                <kbd>→</kbd> Dodge
              </div>
              <div>
                <kbd>↑</kbd> Jump
              </div>
              <div>
                <kbd>↓</kbd> Slide
              </div>
            </div>
            <div className="swipe">Swipe ← → to dodge · ↑ jump · ↓ slide</div>
          </footer>
        </section>
      ) : phase === "quiz" && q ? (
        <div className="veil">
          <article className="card" aria-live="polite">
            <div className="label">
              {selected === null ? (
                <>
                  Second chance · {game.revives + 1} / 2{" "}
                  <b>
                    <span id="seconds">{Math.ceil(game.remaining)}</span>s
                  </b>
                </>
              ) : game.saved ? (
                "Saved!"
              ) : selected === -1 ? (
                "Time’s up"
              ) : (
                "Incorrect"
              )}
            </div>
            {selected === null ? (
              <>
                <div className="track">
                  <div id="bar" />
                </div>
                {game.revives === 0 && q.difficulty === "hard" && (
                  <p>
                    Clue · {q.book} · Starts with {q.options[q.correctIndex][0]}
                  </p>
                )}
              </>
            ) : (
              <p className="ref">
                {q.book} {q.chapter}:{q.verse}
              </p>
            )}
            <h2>{q.question}</h2>
            {q.options.map((opt, i) => (
              <button
                key={i}
                disabled={selected !== null}
                className={
                  "option " +
                  (selected === null
                    ? ""
                    : q.correctIndex === i
                      ? "right"
                      : selected === i
                        ? "wrong"
                        : "dim")
                }
                onClick={() => answer(i)}
              >
                <span>{i + 1}</span>
                {opt}
                {selected !== null && q.correctIndex === i && (
                  <strong className="ml-auto">✓</strong>
                )}
              </button>
            ))}
          </article>
        </div>
      ) : phase === "countdown" ? (
        <div className="call" id="count">
          {Math.ceil((3 * game.remaining) / c.countdown)}
        </div>
      ) : phase === "caught" ? (
        <div className="call">Caught!</div>
      ) : phase === "gameOver" ? (
        <div className="veil">
          <article className="card text-center">
            <div className="label">David · {game.revives} / 2 revives</div>
            <h2 className="over">Game Over</h2>
            <div className="totals">
              {[
                ["Distance", Math.floor(run.distance) + " m"],
                ["Coins", run.coins],
                ["Score", game.score],
                ["High score", game.high],
              ].map(([key, val]) => (
                <div key={key}>
                  {key}
                  <strong>{val}</strong>
                </div>
              ))}
            </div>
            {game.storageFailed && (
              <p>Browser storage unavailable. Progress is temporary.</p>
            )}
            <button className="start" onClick={() => game.start()}>
              <span>Run Again</span>
            </button>
            <button className="menu" onClick={() => game.start(true)}>
              Menu
            </button>
          </article>
        </div>
      ) : null}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
