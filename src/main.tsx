import React, { useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { create } from "zustand";
import * as T from "three";
import { config as c } from "./config";
import { feedback, reduceMotion } from "./feedback";
import { coinLead, coinLift, coinsPerRow, kinds, type Action } from "./game";
import { Icon, Gallery, Settings } from "./interface";
import { runners, type Runner } from "./roster";
import { sound, remember } from "./sound";
import { usePair, useArt, Renderer, dust } from "./art";
import { track } from "./track";
import { coin, obstacle } from "./models";
import "@fontsource/cinzel/latin-900.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import { pursuit } from "./pursuit";
import { Session } from "./session";
import { shadeStreet } from "./mobile";
import { softwareRenderer } from "./compat";
const android = /Android/i.test(navigator.userAgent);
const safe = new URLSearchParams(location.search).get("safe") === "1";
function createRenderer(options: T.WebGLRendererParameters) {
  const canvas = options.canvas as HTMLCanvasElement;
  const context = safe
    ? null
    : canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        powerPreference: "default",
      });
  if (!context) return softwareRenderer(canvas);
  return new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: false,
  });
}
const diagnostics = new URLSearchParams(location.search).get("perf") === "1";
const useGame = create(() => ({ revision: 0 }));
const game = new Session(
  {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  },
  (name) => {
    sound.effect(name);
    window.dispatchEvent(new Event(name));
  },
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
function world({
  paving,
  walls,
  compact,
  software,
}: ReturnType<typeof useArt>) {
  const scene = new T.Group();
  const path = track(paving, walls, compact);
  scene.add(path.root);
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
    token = coin(compact);
  for (const block of blocks) block.castShadow = block.receiveShadow = true;
  const motes = dust();
  const tokens = new T.InstancedMesh(
    token.geometry,
    token.material,
    game.run.rows.length * coinsPerRow,
  );
  tokens.frustumCulled = false;
  const transform = new T.Object3D();
  const fx = feedback();
  scene.add(fx.dust.mesh, fx.sparks.mesh, motes);
  path.root.add(tokens);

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
    path.root.add(group);
    return { group, props };
  });
  if (compact && !software) shadeStreet(path.root);
  scene.add(shadow);
  return {
    scene,
    shadow,
    path,
    rows,
    motes,
    tokens,
    transform,
    fx,
  };
}
function Course({
  onReady,
  low,
  runner,
  preview,
}: {
  onReady: (loaded: boolean) => void;
  low: boolean;
  runner: Runner;
  preview: boolean;
}) {
  const { hero, giant } = usePair(runner);
  const landing = useRef(0),
    bankAngle = useRef(0);
  const chaseSide = useRef(-1),
    chaseX = useRef(0);
  const turn = useRef(0);
  const lastPlant = useRef(0);
  const roll = useRef(0);
  const lastRun = useRef(game.run);
  const quality = useRef({ frames: 0, total: 0 });
  const meter = useRef({ frames: 0, total: 0 });

  const art = useArt();
  const { scene, shadow, path, rows, motes, tokens, transform, fx } = useMemo(
    () => world(art),
    [art],
  );
  useEffect(() => {
    const frame = requestAnimationFrame(() => onReady(true));
    return () => cancelAnimationFrame(frame);
  }, [onReady]);
  const cam = useRef<T.PerspectiveCamera>(null!);
  useFrame(({ gl, size, setDpr, viewport }) => {
    const now = performance.now();
    const elapsed = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (document.hidden || game.paused) return;
    const dt = Math.min(0.1, elapsed);
    const before = game.run;
    const landings = before.landings,
      coins = before.coins,
      air = before.air,
      slide = before.slide;
    if (game.active) {
      if (diagnostics) {
        const sample = meter.current;
        sample.total += elapsed;
        sample.frames++;
        if (sample.total >= 1) {
          const output = document.getElementById("performance");
          if (output)
            output.textContent =
              Math.round(sample.frames / sample.total) +
              " fps · " +
              (art.software ? "CPU " : "GPU ") +
              (gl.domElement.width / size.width).toFixed(2) +
              "×";
          sample.frames = sample.total = 0;
        }
      }
      const stats = quality.current;
      stats.frames++;
      stats.total += elapsed;
      if (
        "adaptFrameTime" in gl &&
        typeof gl.adaptFrameTime === "function" &&
        stats.frames >= 12
      ) {
        gl.adaptFrameTime(stats.total / stats.frames, size.width, size.height);
        stats.total = stats.frames = 0;
      } else if (!art.software && stats.frames >= (android && low ? 12 : 90)) {
        const average = stats.total / stats.frames;
        const min = low ? (android ? 0.5 : 0.72) : 0.85,
          max = low ? 1 : Math.min(window.devicePixelRatio, 1.5);
        const next = Math.max(
          min,
          Math.min(
            max,
            viewport.dpr +
              (average > 0.04
                ? -0.23
                : average > 0.023
                  ? -0.12
                  : average < 0.0175
                    ? 0.04
                    : 0),
          ),
        );
        if (next !== viewport.dpr) setDpr(next);
        stats.total = 0;
        stats.frames = 0;
      }
    }
    if (!game.active) meter.current.frames = meter.current.total = 0;

    game.advance(game.active ? dt : elapsed);
    if (before.coins > coins) sound.effect("coin");
    if (air < 0 && before.air >= 0) sound.effect("jump");
    if (before.slide > slide) sound.effect("slide");

    const { run, phase, remaining, selected } = game;
    const active = game.active;
    const d = run.distance,
      time = d * 0.11;
    const camera = cam.current;
    const portrait = Math.max(
      0,
      Math.min(1, (0.85 - size.width / size.height) * 2.4),
    );
    const reset = lastRun.current !== run;
    lastRun.current = run;
    const picked = before.coins > coins;
    const calm = reduceMotion.matches;
    fx.counters(game.score, picked, dt, active);
    if (reset) lastPlant.current = 0;
    if (run.turns.serial !== lastPlant.current) {
      lastPlant.current = run.turns.serial;
      sound.effect("turn");
      if (!calm && run.y === 0)
        fx.dust.fire(run.x + run.turns.choice * 0.115, 0.045);
    }
    const bend = path.update(run.turns, d);

    if (!calm) {
      if (before.landings !== landings) fx.dust.fire(run.x, 0.06);
      if (picked) fx.sparks.fire(run.x, run.pickupY);
    }
    fx.dust.update(dt, reset);
    fx.sparks.update(dt, reset);
    const approach = pursuit(phase, remaining, run.shield, game.revives);
    const crane = Math.max(0, approach);
    const racing = phase !== "menu";
    const crashAge =
      phase === "stumbling"
        ? c.stumble - remaining
        : phase === "caught" && game.revives >= c.maxRevives
          ? c.caught - remaining
          : 1;
    const shake = calm
      ? 0
      : c.shake * Math.max(0, 1 - crashAge / c.shakeTime) ** 2;
    const bob =
      !calm && active && run.y === 0 && run.slide === 0
        ? c.bob * Math.sin(d * c.bobFrequency)
        : 0;
    camera.fov = racing
      ? c.fov +
        portrait * c.portraitFov +
        (c.fovGain * (run.speed - c.startSpeed)) / (c.maxSpeed - c.startSpeed)
      : 54 + portrait * 10;
    camera.position.z = racing
      ? c.cameraBack + portrait * c.portraitBack + crane * 0.62
      : 6.65 + portrait * 0.88;
    camera.position.y =
      (racing
        ? c.cameraHeight + portrait * c.portraitHeight + crane * 1.04
        : 3.06 + portrait * 0.68) +
      run.y * 0.1 +
      bob +
      shake * Math.cos(crashAge * 109);
    const side = run.lane * c.lane - run.x;
    const target =
      calm || !active
        ? 0
        : (c.lean * Math.sign(side) * run.move) / c.laneSeconds;
    roll.current = reset
      ? 0
      : T.MathUtils.damp(roll.current, target, c.leanRate, dt);
    const width =
      (camera.position.z *
        Math.tan((camera.fov * Math.PI) / 360) *
        size.width) /
      size.height;
    const offset = Math.max(0.1, width - 0.69);
    const following = T.MathUtils.damp(
      camera.position.x,
      run.x * c.follow,
      c.followRate,
      dt,
    );
    camera.position.x =
      (d === 0
        ? 0
        : T.MathUtils.clamp(following, run.x - offset, run.x + offset)) +
      shake * Math.sin(crashAge * 84);
    camera.rotation.set(
      racing ? -c.pitch - crane * 0.104 : -0.145,
      0,
      roll.current + shake * 0.14 + (calm ? 0 : bend * c.turnTilt),
    );
    scene.visible = !preview;
    if (preview) {
      camera.position.set(0, size.height < 550 ? 2.48 : 2.74, 7.25);
      camera.fov = 52;
      camera.rotation.x = -0.124;
      turn.current += dt * 0.92;
    }
    camera.updateProjectionMatrix();

    const cue = document.getElementById("turn-cue");
    if (cue) {
      const turns = run.turns;
      const left = (turns.at - d) / run.speed;
      const open = left <= c.turnWindow || !!turns.choice;
      cue.hidden =
        left > c.turnReaction || turns.plant !== null || left < 0 || !active;
      if (!cue.hidden) {
        const arrows =
          turns.choice === 1
            ? "RIGHT ✓"
            : turns.choice === -1
              ? "✓ LEFT"
              : turns.exit === 1
                ? "RIGHT →"
                : turns.exit === -1
                  ? "← LEFT"
                  : "← EITHER →";
        const label = (open ? "" : "Ahead · ") + arrows;
        if (cue.textContent !== label) cue.textContent = label;
        cue.classList.toggle("open", open);
      }
    }
    tokens.count = 0;
    rows.forEach(({ group, props }, i) => {
      const row = run.rows[i];
      const gap = d - row.z;
      path.place(group, row.z, 0, 0);
      group.visible =
        gap > (art.compact ? -47 : -69) &&
        (row.z < run.turns.center || run.turns.plant !== null);
      props.forEach((lane, j) =>
        lane.forEach((m, k) => (m.visible = row.blocks[j] === kinds[k])),
      );
      for (let j = 0; j < coinsPerRow; j++) {
        const lead = coinLead(row, j),
          z = gap + lead;
        if (row.coins & (1 << j) || z > 6 || z < (art.compact ? -43 : -63))
          continue;
        const at = row.z - lead;
        if (at >= run.turns.at && run.turns.plant === null) continue;
        path.place(
          transform,
          at,
          (row.trail - 1) * c.lane,
          c.coinHeight + coinLift(row, lead) + 0.052 * Math.sin(time * 3 + j),
        );
        transform.rotation.y += time * 3.4 + j * 0.36;
        transform.updateMatrix();
        tokens.setMatrixAt(tokens.count++, transform.matrix);
      }
    });
    tokens.instanceMatrix.needsUpdate = true;
    motes.visible = !low;
    if (!low) {
      motes.position.set(
        Math.sin(time) * 0.68,
        Math.sin(time * 0.6) * 0.22,
        d % 26,
      );
      const pos = motes.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i) + motes.position.z;
        if (z > 4) pos.setZ(i, pos.getZ(i) - 26);
        if (z < -22) pos.setZ(i, pos.getZ(i) + 26);
      }
      pos.needsUpdate = true;
      motes.frustumCulled = false;
    }
    const dropOnHit =
      phase === "stumbling"
        ? c.stumble - remaining
        : phase === "caught" && game.revives >= c.maxRevives
          ? c.caught - remaining
          : active
            ? 0
            : 1;
    hero.body.position.set(
      run.x,
      run.y * (1 - T.MathUtils.smoothstep(dropOnHit, 0, 0.19)),
      0,
    );
    hero.body.rotation.y = preview
      ? Math.PI + Math.sin(turn.current) * 0.65
      : 0;
    if (!preview)
      hero.body.rotation.y = run.turns.cameraYaw - run.turns.runnerYaw;
    hero.body.scale.setScalar(preview ? (size.height < 550 ? 1.38 : 1.55) : 1);

    if (reset) {
      landing.current = 0;
      bankAngle.current = 0;
    }
    const direction =
      run.move > 0 ? Math.sign(run.lane * c.lane - run.from) : 0;
    bankAngle.current = T.MathUtils.damp(
      bankAngle.current,
      active ? -direction * 0.285 : 0,
      direction ? 24 : 13,
      dt,
    );
    hero.body.rotation.z = bankAngle.current - bend * 0.26;
    if (active && run.landings !== landings) landing.current = 0.14;
    else landing.current = Math.max(0, landing.current - dt);
    const motion = game.correcting
      ? "run"
      : phase === "caught" || phase === "gameOver"
        ? "caught"
        : phase === "stumbling" || phase === "quiz"
          ? "stumble"
          : !active
            ? "idle"
            : run.slide > 0
              ? "slide"
              : run.air >= 0
                ? "jump"
                : landing.current > 0
                  ? "land"
                  : "run";
    const pose =
      motion === "jump"
        ? run.air
        : motion === "slide"
          ? c.slide - run.slide
          : motion === "land"
            ? 0.14 - landing.current
            : undefined;
    // Synchronize impacts to the state clock, even after a long frame.
    const impactTime =
      phase === "caught"
        ? c.caught - remaining
        : phase === "stumbling"
          ? c.stumble - remaining
          : undefined;
    if (phase !== "quiz" || game.correcting)
      hero.animate(
        motion,
        dt,
        run.speed,
        game.correcting ? d + run.turns.recovery : d,
        impactTime ?? pose,
      );
    shadow.position.set(run.x, 0.037, 0);
    shadow.material.opacity = (low ? 0.35 : 0.17) / (1 + run.y);

    giant.body.visible = approach >= 0;
    if (!giant.body.visible) {
      chaseSide.current = run.x < -0.5 ? 1 : -1;
      chaseX.current = run.x;
    }
    if (giant.body.visible) {
      const humanoid = runner.asset === "Goliath",
        horse = runner.asset === "Chariot",
        wave = runner.asset === "Wave";
      const catchTime = phase === "caught" ? 1 - remaining / c.caught : 0;
      const grab = T.MathUtils.smootherstep(catchTime, 0.25, 0.76);
      const side = chaseSide.current;
      chaseX.current = T.MathUtils.damp(chaseX.current, run.x, 10, dt);
      const behind = humanoid ? 1.43 : horse ? 2.91 : wave ? 2.64 : 2.44;
      const contact = humanoid ? 0.42 : horse ? 1.22 : wave ? 0.65 : 0.85;
      // Bring the near flank to the runner, keeping the carriage and crest off axis.
      const offset = T.MathUtils.lerp(
        humanoid ? 1.05 : wave ? 0.35 : 1.03,
        humanoid ? 0.69 : horse ? 1.56 : wave ? 1.96 : 1.39,
        grab,
      );
      giant.body.position.set(
        T.MathUtils.lerp(
          camera.position.x + side * (humanoid ? 1.5 : 0),
          chaseX.current + side * offset,
          approach,
        ),
        0,
        T.MathUtils.lerp(
          camera.position.z + 0.12,
          T.MathUtils.lerp(behind, contact, grab),
          approach,
        ),
      );
      giant.body.rotation.y =
        side * (humanoid ? 0.35 + 0.51 * grab : (wave ? 0.36 : 0.57) * grab);
      if (phase !== "quiz" || game.correcting)
        giant.animate(
          phase === "caught"
            ? "caught"
            : phase === "countdown"
              ? "idle"
              : "run",
          dt,
          run.speed,
          undefined,
          phase === "caught" ? impactTime : undefined,
        );
    }
    const bar = document.getElementById("bar");
    if (bar && selected === null)
      bar.style.transform = "scaleX(" + remaining / c.quiz + ")";
    const shield = document.getElementById("shield");
    if (shield) shield.hidden = run.shield <= 0 || !!(cue && !cue.hidden);
    for (const [id, val] of [
      ["distance", Math.floor(d)],
      ["coins", phase === "menu" ? game.bank : run.coins],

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
      <fog attach="fog" args={["#ffb377", 11, art.compact ? 47 : 74]} />
      <hemisphereLight args={["#ffece5", "#ffb482", 1.63]} />
      <directionalLight
        castShadow={!low}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00035}
        shadow-normalBias={0.026}
        shadow-radius={3}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-far={55}
        position={[12, 12, -10]}
        color="#ffde98"
        intensity={3.12}
      />
      <directionalLight
        position={[-6, 4, 4]}
        intensity={1.12}
        color="#ffe4d9"
      />
      <primitive object={scene} />
      <primitive object={hero.body} />
      <primitive object={giant.body} />
      <Renderer low={low} game={game} />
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
  const [loaded, setLoaded] = React.useState(false);
  const [low, setLow] = React.useState(() => {
    try {
      const preference = localStorage.getItem("covenant.low");
      return safe || preference === "1" || (android && preference === null);
    } catch {
      return true;
    }
  });

  useGame();
  const [panel, show] = React.useState<"settings" | "gallery" | null>(null);
  const [index, setIndex] = React.useState(0);
  const [capable, capability] = React.useState(true);
  const preview = panel === "gallery";
  const runner = preview ? runners[index] : game.runner;
  const move = (d: number) =>
    setIndex((i) => (i + d + runners.length) % runners.length);
  const refresh = () => useGame.setState((s) => ({ revision: s.revision + 1 }));
  const mute = () => {
    sound.mute();
    refresh();
  };
  const close = () => show(null);

  const { phase, paused, question: q, selected, run } = game;
  const ready = phase === "menu",
    playing = game.active;
  useEffect(() => {
    sound.state(phase, paused);
  }, [phase, paused]);
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("pointerup", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("pointerup", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  const touch = useRef<number[] | null>(null);
  useEffect(() => {
    touch.current = null;
  }, [phase, paused]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.repeat || !loaded) return;
      if (panel) {
        if (e.code === "Escape") close();
        if (preview && e.code === "ArrowLeft") move(-1);
        if (preview && e.code === "ArrowRight") move(1);
        return;
      }
      if (
        (e.code === "Enter" || e.code === "Space") &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(":focus-visible")
      )
        return;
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
      sound.visibilityChanged();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", key);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", blur);
    };
  }, [panel, loaded]);

  return (
    <main
      style={{ touchAction: playing ? "none" : "pan-y" }}
      data-phase={phase}
      className="fixed inset-0 overflow-hidden select-none"
      onPointerDown={(e) => {
        if (
          (playing || preview) &&
          !(e.target as HTMLElement).closest("button")
        )
          touch.current = [e.clientX, e.clientY];
      }}
      onPointerMove={(e) => {
        if ((!playing && !preview) || !touch.current) return;
        const x = e.clientX - touch.current[0],
          y = e.clientY - touch.current[1];
        if (Math.max(Math.abs(x), Math.abs(y)) < c.swipePixels) return;
        if (preview) {
          if (Math.abs(x) > Math.abs(y)) move(x < 0 ? 1 : -1);
          touch.current = null;
          return;
        }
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
      <div className={preview ? "studio" : "sky"} />
      <Canvas
        shadows={low ? false : "percentage"}
        dpr={low ? (android ? 0.78 : 1) : [1, 1.5]}
        gl={createRenderer}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            pause(true);
            setLow(true);
          });
          if (!gl.extensions.has("EXT_color_buffer_float")) {
            capability(false);
            setLow(true);
          }
        }}
      >
        <Course
          onReady={setLoaded}
          low={low}
          runner={runner}
          preview={preview}
        />
      </Canvas>
      {!loaded && (
        <div className="loading">
          Loading the road… <a href="?safe=1">Use compatibility mode</a>
        </div>
      )}
      <header
        className={
          "absolute flex items-center gap-2 " + (playing ? "raceHud" : "")
        }
      >
        {preview && (
          <button className="round" aria-label="Back to menu" onClick={close}>
            <Icon name="back" />
          </button>
        )}
        {playing ? (
          <div className="ledger">
            <div className="points">
              <span className="caption">Score</span>
              <strong id="score">{game.score}</strong>
            </div>
            <div className="smallStats">
              <div aria-label="Coins">
                <i />
                <span id="coins">{run.coins}</span>
              </div>
              <div aria-label="Distance">
                <svg
                  viewBox="0 0 20 20"
                  width="17"
                  height="17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M4 18V2l13 3-4 4 4 4-13-3" />
                </svg>
                <span id="distance">{Math.floor(run.distance)}</span> m
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="stat">
              <i />
              <span id="coins">{ready ? game.bank : run.coins}</span>
            </div>
            {ready ? (
              <div className="stat" aria-label="High score">
                <Icon name="trophy" />
                {game.high}
              </div>
            ) : (
              <div className="stat">
                <span id="distance">{Math.floor(run.distance)}</span> m
              </div>
            )}
          </>
        )}
        <button
          aria-label={sound.muted ? "Unmute" : "Mute"}
          className="round ml-auto"
          onClick={mute}
        >
          <Icon name={sound.muted ? "mute" : "volume"} />
        </button>
        {playing && (
          <button
            aria-label="Pause"
            className="round"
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
        )}
        {(ready || paused) && !preview && (
          <button
            aria-label="Settings"
            className="round"
            onClick={() => show("settings")}
          >
            <Icon name="settings" />
          </button>
        )}
      </header>
      {playing && <div className="turnCue" id="turn-cue" hidden />}
      {diagnostics && playing && <output id="performance">fps …</output>}
      {playing && (
        <div id="shield" hidden={run.shield <= 0} className="notice">
          ✦ Protected ✦
        </div>
      )}
      {panel === "settings" ? (
        <Settings
          muted={sound.muted}
          mute={mute}
          low={low}
          close={close}
          refresh={refresh}
          capable={capable}
          flip={() => {
            setLow(!low);
            remember("low", !low);
          }}
        />
      ) : preview ? (
        <Gallery runner={runner} game={game} close={close} move={move} />
      ) : paused || ready ? (
        <section className="absolute inset-0 pointer-events-none text-center">
          <div className="title">
            <div className="ornament">
              <span>✦</span>
            </div>
            <h1>{ready ? "Covenant Run" : "Paused"}</h1>
            {ready ? (
              <button
                aria-label="Choose runner"
                className="choose pointer-events-auto"
                onClick={() => {
                  setIndex(runners.indexOf(game.runner));
                  show("gallery");
                }}
              >
                <Icon name="people" /> {runner.name} <Icon name="next" />
              </button>
            ) : (
              <div className="sub">
                {runner.name} · {2 - game.revives} revives left
              </div>
            )}
          </div>
          <footer className="absolute w-full">
            <button
              className="start pointer-events-auto"
              disabled={!loaded}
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
            <div className="swipe">← → Dodge or turn · ↑ Jump · ↓ Slide</div>
          </footer>
        </section>
      ) : phase === "quiz" && q && !game.correcting ? (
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
            <div className="label">
              {game.runner.name} · {game.revives} / 2 revives
            </div>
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
class StartupGuard extends React.Component<React.PropsWithChildren> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="loading">
        Game could not load.{" "}
        <a href={safe ? "./" : "?safe=1"}>
          {safe ? "Retry" : "Use compatibility mode"}
        </a>
      </div>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <StartupGuard>
    <App />
  </StartupGuard>,
);
