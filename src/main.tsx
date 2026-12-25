import React, { useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { create } from "zustand";
import * as T from "three";
import { config as c } from "./config";
import { Run, kinds, type Action } from "./game";
import { david, town, road, coin, obstacle } from "./models";
import "@fontsource/cinzel/latin-900.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
type Phase = "ready" | "running" | "paused" | "crash";
const useGame = create(() => ({ phase: "ready" as Phase }));
let run = new Run();
function setPhase(phase: Phase) {
  if (phase === "running" && useGame.getState().phase !== "paused")
    run = new Run();
  useGame.setState({ phase });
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
  const rows = run.rows.map(() => {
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
  return { scene, hero, shadow, roads, towns, rows };
}
function Course() {
  const { scene, hero, shadow, roads, towns, rows } = useMemo(world, []);
  const cam = useRef<T.PerspectiveCamera>(null!);
  const timer = useRef(0);
  useFrame(({ size }, delta) => {
    const dt = Math.min(delta, 0.1),
      phase = useGame.getState().phase,
      active = phase === "running";
    if (active) {
      run.advance(dt);
      if (run.hit) setPhase("crash");
    }
    if (active || phase === "ready") timer.current += dt;
    const time = timer.current,
      d = run.distance;
    const camera = cam.current;
    const portrait = Math.max(
      0,
      Math.min(1, (0.85 - size.width / size.height) * 2.4),
    );
    camera.fov =
      c.fov +
      portrait * 10 +
      (c.fovGain * (run.speed - c.startSpeed)) / (c.maxSpeed - c.startSpeed);
    camera.position.x = T.MathUtils.damp(
      camera.position.x,
      run.x * c.follow,
      c.followRate,
      dt,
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
    const stride = phase === "ready" ? 0 : Math.sin(d * 1.55),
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
    for (const [id, val] of [
      ["distance", Math.floor(d)],
      ["coins", run.coins],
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
  const phase = useGame((s) => s.phase);
  const ready = phase === "ready",
    playing = phase === "running";
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const p = useGame.getState().phase;
      if (e.repeat) return;
      if (e.code === "Escape" || e.code === "KeyP") {
        if (p === "running" || p === "paused")
          setPhase(p === "paused" ? "running" : "paused");
        return;
      }
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (p !== "running") {
          setPhase("running");
          return;
        }
      }
      if (actions[e.code] && p === "running") {
        e.preventDefault();
        run.input(actions[e.code]);
      }
    }
    function blur() {
      if (useGame.getState().phase === "running") setPhase("paused");
    }
    window.addEventListener("keydown", key);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", blur);
    };
  }, []);
  const touch = useRef<number[] | null>(null);
  return (
    <main
      className="fixed inset-0 overflow-hidden select-none touch-none"
      onPointerDown={(e) => {
        if (playing) touch.current = [e.clientX, e.clientY];
      }}
      onPointerMove={(e) => {
        if (!playing || !touch.current) return;
        const x = e.clientX - touch.current[0],
          y = e.clientY - touch.current[1];
        if (Math.max(Math.abs(x), Math.abs(y)) < c.swipePixels) return;
        run.input(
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
      <header className="absolute flex items-center gap-3">
        <div className="stat">
          <i /> <span id="coins">0</span>
        </div>
        <div className="stat">
          <span id="distance">0</span> m
        </div>
        {playing && (
          <button
            aria-label="Pause"
            className="pause ml-auto"
            onClick={() => setPhase("paused")}
          >
            Ⅱ
          </button>
        )}
      </header>
      {!playing && (
        <section className="absolute inset-0 pointer-events-none text-center">
          <div className="title">
            <div className="ornament">
              <span>✦</span>
            </div>
            <h1>
              {ready
                ? "Covenant Run"
                : phase === "paused"
                  ? "Paused"
                  : "Collision"}
            </h1>
            <div className="sub">
              {ready ? "David" : phase === "paused" ? "Run on hold" : run.hit}
            </div>
          </div>
          <footer className="absolute w-full">
            <button
              className="start pointer-events-auto"
              onClick={() => setPhase("running")}
            >
              <span>
                <svg width="20" height="22" viewBox="0 0 20 22">
                  <path d="M2 1L19 11L2 21Z" fill="currentColor" />
                </svg>
                {ready ? "Start run" : phase === "paused" ? "Resume" : "Retry"}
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
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
