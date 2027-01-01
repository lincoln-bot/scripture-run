import * as T from "three";
import { batch } from "./models";
import { halo } from "./atmosphere";
import { config as c } from "./config";
import type { Run } from "./game";
import { verses } from "./faith";

let stockState = -1;
let previousMeter: HTMLElement | null = null,
  previousFill = -1,
  previousSeconds = -1,
  previousSurge = -1,
  previousTrim = false;
export function syncPowerHUD(
  run: Run,
  scrolls: number,
  torches: number,
  oldScrolls: number,
  oldTorches: number,
  survivors: number,
  smashed: number,
  shatters: number,
) {
  const e = run.events;
  const meter = document.getElementById("faith-power");
  const label = document.getElementById("faith-level");
  const warning = document.getElementById("surge-warning");
  if (!meter || !label || !warning) return;
  const ready = e.charge === c.chargeCoins;
  const pct = Math.ceil(
    100 * (e.active ? e.remaining / e.duration : e.charge / c.chargeCoins),
  );
  const seconds = Math.ceil(e.remaining),
    surge = Math.ceil(e.surge),
    trim = scrolls >= 3;
  const fresh = previousMeter !== meter;
  const state =
    run.shields + 4 * Math.ceil(run.faith) + 40 * Math.ceil(run.shield);
  if (fresh || state !== stockState) {
    const stock = document.getElementById(
      "shield-stock",
    ) as HTMLButtonElement | null;
    const badge = document.getElementById("stock-count");
    if (stock && badge) {
      stockState = state;
      stock.disabled = !run.shields || run.faith > 0 || run.shield > 0;
      stock.classList.toggle("lit", run.faith > 0);
      badge.textContent = "×" + run.shields;
      stock.setAttribute(
        "aria-label",
        "Shield of Faith, " + run.shields + " stored",
      );
    }
  }
  if (
    fresh ||
    pct !== previousFill ||
    seconds !== previousSeconds ||
    trim !== previousTrim
  ) {
    label.textContent = seconds ? seconds + "s" : pct + "%";
    meter.style.setProperty("--charged", pct + "%");
    meter.classList.toggle("ready", ready);
    meter.classList.toggle("radiant", trim);
    meter.classList.toggle("powered", !!e.active);
    previousFill = pct;
    previousSeconds = seconds;
    previousTrim = trim;
  }
  if (fresh || surge !== previousSurge) {
    warning.textContent = surge ? "CHASER SURGE!  ·  " + surge + "s" : "";
    previousSurge = surge;
  }
  previousMeter = meter;
  const note =
    run.shatters > shatters
      ? "+100 Faith Smash!"
      : e.survivors > survivors
        ? "+500 Surge Survivor"
        : e.scrolls > oldScrolls
          ? verses[(scrolls - 1) % verses.length] +
            "\n+100 Shekels · " +
            (scrolls === 3
              ? "Radiant Faith unlocked"
              : scrolls < 3
                ? "Scroll " + scrolls + "/3"
                : "Scroll " + scrolls)
          : e.torches > oldTorches
            ? torches === 10
              ? "Gideon unlocked!"
              : "Gideon Torch · " + torches + (torches < 10 ? " / 10" : "")
            : e.smashed > smashed && e.hero === "David"
              ? "+" + (e.smashed - smashed) * 25 + " Stone Slingshot"
              : "";
  if (!note) return;
  const toast = document.getElementById("faith-toast");
  if (toast) {
    toast.textContent = note;
    toast.getAnimations?.().forEach((a) => a.cancel());
    toast.animate?.(
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.08 },
        { opacity: 1, offset: 0.86 },
        { opacity: 0 },
      ],
      { duration: note.includes("Stone") ? 750 : 3400 },
    );
  }
}

// All geometry, instance buffers and transforms belong to the world, never a frame.
export function faithFx() {
  const root = new T.Group(),
    matrix = new T.Object3D();
  const ink = new T.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const flame = batch(ink),
    scroll = batch(ink),
    danger = batch(ink),
    safe = batch(ink);
  const gem = new T.OctahedronGeometry(0.5),
    rod = new T.CylinderGeometry(0.5, 0.5, 1, 8);
  flame.add("#8d391a", 0, -0.23, 0, 0.12, 0.75, 0.12, rod);
  flame.add("#ffb62d", 0, 0.04, 0, 0.34, 0.24, 0.34, rod);
  flame.add("#ff620e", 0, 0.35, 0, 0.5, 0.82, 0.5, gem);
  flame.add("#fffadb", 0, 0.33, 0.11, 0.34, 0.57, 0.34, gem);
  scroll.add("#fff0aa", 0, 0, 0, 0.7, 0.83, 0.09);
  for (const s of [-1, 1]) {
    scroll.add("#fc9812", 0, s * 0.43, 0, 0.18, 0.95, 0.18, rod, Math.PI / 2);
    scroll.add("#ac5728", 0, s * 0.19, 0, 0.46, 0.035, 0.13);
  }
  scroll.add("#c5281b", 0, 0, 0, 0.32, 0.32, 0.34, gem);
  for (const s of [-1, 1]) {
    danger.add("#ff2219", s * 0.79, 0, 0, 0.1, 0.03, 11);
    safe.add("#47ffc6", s * 0.79, 0, 0, 0.08, 0.03, 7);
    for (let i = -4; i <= 4; i += 2)
      danger.add(
        "#ff4b26",
        s * 0.33,
        0,
        i,
        0.74,
        0.035,
        0.24,
        undefined,
        0,
        s * 0.49,
      );
  }
  const torch = flame.finish();
  function relic(mesh: T.Mesh) {
    const group = new T.Group();
    group.add(mesh, new T.Mesh(new T.PlaneGeometry(2.5, 2.5), halo("#ffac14")));
    root.add(group);
    return group;
  }
  const parchment = relic(scroll.finish()),
    fire = relic(torch);
  function pool(mesh: T.Mesh, size: number) {
    const p = new T.InstancedMesh(mesh.geometry, mesh.material, size);
    p.frustumCulled = false;
    p.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(p);
    return p;
  }
  const strips = danger.finish();
  strips.material = ink.clone();
  const warnings = pool(strips, 3),
    guides = pool(safe.finish(), 54),
    torches = pool(torch, 6);
  const gold = batch(ink);
  gold.add("#fff899", 0, 0, 0, 0.25, 0.25, 0.29, gem);
  gold.add("#ffac15", 0, 0, 0.12, 0.14, 0.14, 0.45, gem);
  const sparks = pool(gold.finish(), 20),
    pools = [warnings, guides, torches, sparks];
  function put(p: T.InstancedMesh, x: number, y: number, z: number) {
    matrix.position.set(x, y, z);
    matrix.updateMatrix();
    p.setMatrixAt(p.count++, matrix.matrix);
  }
  const loop = batch(ink);
  loop.add(
    "#ffd643",
    0,
    0,
    0,
    1,
    1,
    1,
    new T.TorusGeometry(0.86, 0.033, 4, 32),
  );
  const ring = loop.finish(),
    wave = ring.clone();
  const glow = new T.Mesh(new T.PlaneGeometry(3.4, 3.4), halo("#ffc245"));
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 16, 10),
    new T.MeshBasicMaterial({
      color: 0xffcd38,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  const rim = ring.clone(),
    orbit = ring.clone();
  const bricks = batch(ink);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 0.68 + ((i % 2) - 0.5) * 0.21;
      bricks.add(
        i === 3 ? "#ecba65" : (i + j) % 2 ? "#81625c" : "#b59171",
        x,
        i * 0.41 + 0.21,
        0,
        0.65,
        0.38,
        0.38,
      );
      bricks.add("#ffdc75", x, i * 0.41 + 0.38, 0.2, 0.64, 0.026, 0.025);
    }
  const wall = bricks.finish();
  root.add(glow, ring, wave, dome, rim, orbit, wall);
  function update(r: Run, visible: boolean) {
    root.visible = visible;
    if (!visible) return;
    const e = r.events,
      a = e.active,
      t = r.distance * 0.22,
      y = Math.max(r.y, e.lift),
      x = r.x;
    dome.visible = rim.visible = orbit.visible = r.faith > 0;
    if (dome.visible) {
      dome.position.set(x, y + 0.96, 0);
      dome.scale.set(1.01, 1.23, 1.01);
      rim.position.copy(dome.position);
      rim.scale.set(1.18, 1.43, 1.18);
      orbit.position.copy(dome.position);
      orbit.rotation.x = Math.PI / 2 + 0.24 * Math.sin(t);
      orbit.scale.setScalar(1.18);
      dome.material.opacity = 0.21 + 0.05 * Math.sin(3 * t);
    }
    wall.visible = a === "Nehemiah";
    if (wall.visible) wall.position.set(x, y, -1.2);
    for (const p of pools) p.count = 0;
    parchment.visible = fire.visible = false;
    for (const row of r.rows) {
      const z = r.distance - row.z;
      if (z > 1 || z < -65) continue;
      if (row.relic) {
        const item = row.relic === "torch" ? fire : parchment;
        item.visible = true;
        item.position.set(
          (row.trail - 1) * c.lane,
          1.43 + 0.16 * Math.sin(t),
          z,
        );
        item.rotation.y = 0.55 * Math.sin(t * 0.7);
        item.rotation.z = 0.16 * Math.cos(t);
      }
      if (e.surge && row.warning >= 0 && row.blocks[row.warning] && z < 0)
        put(warnings, (row.warning - 1) * c.lane, 0.055, z + 5.5);
      if (a === "Deborah" && z < 0 && z > -40)
        for (let j = 0; j < 3; j++)
          if (!row.blocks[j]) put(guides, (j - 1) * c.lane, 0.052, z + 3.5);
    }
    if (warnings.count)
      strips.material.color.setScalar(1.7 + 0.65 * Math.sin(t * 2));
    glow.visible = ring.visible = !!a;
    wave.visible =
      a === "Daniel" ||
      a === "Moses" ||
      a === "Solomon" ||
      a === "Joshua" ||
      a === "Jonah" ||
      a === "Peter";
    if (a) {
      glow.material.color.set(
        a === "Peter" || a === "Jonah"
          ? "#42dfff"
          : a === "Elijah"
            ? "#ff682a"
            : "#ffc245",
      );
      glow.material.opacity = 0.78 * e.intensity;
      glow.position.set(x, y + 1, -0.48);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y + 0.12, 0);
      ring.scale.setScalar(0.9 + 0.1 * Math.sin(t * 4));
      if (wave.visible) {
        const water = a === "Peter" || a === "Jonah",
          radius = water ? 1.3 : 4.5;
        wave.position.set(
          water ? x : 0,
          water ? y : 0.32,
          water
            ? 0
            : -(
                (e.elapsed * (a === "Moses" ? 100 : 45)) %
                (a === "Joshua" ? 60 : a === "Daniel" ? 17 : 48)
              ),
        );
        wave.rotation.x = water ? -1.28 : -0.64;
        wave.scale.set(radius, water ? 0.48 : 1.9, 1);
      }
      if (a === "David")
        for (const shot of e.shots)
          if (shot.z >= 0)
            put(sparks, (shot.lane - 1) * c.lane, 1.12, r.distance - shot.z);
      if (a === "Gideon")
        for (let i = 0; i < 6; i++)
          put(
            torches,
            x + Math.sin(t + (i * Math.PI) / 3) * 1.18,
            0.85,
            Math.cos(t + (i * Math.PI) / 3),
          );
      if (a === "Esther" || a === "Ruth")
        for (let i = 0; i < 20; i++)
          put(
            sparks,
            x + 2 * Math.sin(i * 7),
            4 - ((t + i * 0.37) % 4),
            -1 - (i % 5),
          );
    }
    for (const p of pools) {
      p.visible = p.count > 0;
      if (p.visible) p.instanceMatrix.needsUpdate = true;
    }
  }
  return { root, update };
}
