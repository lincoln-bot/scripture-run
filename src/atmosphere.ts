import * as T from "three";
import { config as c } from "./config";
import { transition } from "./biomes";
import { batch } from "./models";
import { powers, type Power } from "./game";

const palettes = [
  // Horizon, sun, ambient sky, reflected ground light and baked mobile street.
  ["#ffca89", "#ffecbc", "#fff5dc", "#ffc78c", "#fff9ed", 3.05, 1.7],
  ["#ef8258", "#ff9a52", "#ffc99f", "#c57e76", "#ffb283", 2.65, 1.42],
  ["#403e79", "#accaff", "#a6baff", "#cf8280", "#747cbc", 1.06, 1.13],
] as const;
const phases = palettes.map(([fog, key, sky, ground, tint, sun, ambient]) => ({
  fog: new T.Color(fog),
  key: new T.Color(key),
  sky: new T.Color(sky),
  ground: new T.Color(ground),
  tint: new T.Color(tint),
  sun,
  ambient,
}));

// A single tiny falloff texture for every torch and orb. No local lights or extra bloom pass.
function makeGlow() {
  const data = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < 1024; i++) {
    const r = Math.hypot((i % 32) - 15.5, (i >> 5) - 15.5) / 16;
    data.fill(255, i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 2;
  }
  const t = new T.DataTexture(data, 32, 32);
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const glow = makeGlow();
export function halo(color: string) {
  return new T.MeshBasicMaterial({
    color,
    map: glow,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}
function torches(compact: boolean, software: boolean) {
  const root = new T.Group(),
    brass = batch(new T.MeshBasicMaterial({ vertexColors: true }));
  const stem = new T.CylinderGeometry(0.049, 0.09, 1, 6);
  const cup = new T.CylinderGeometry(0.18, 0.085, 0.23, 8);
  const flame = new T.OctahedronGeometry();
  brass.add("#522638", 0, 0.74, 0, 1, 1, 1, stem);
  brass.add("#c37632", 0, 1.27, 0, 1, 1, 1, cup);
  brass.add("#ff762e", 0, 1.53, 0, 0.148, 0.34, 0.148, flame, 0.14);
  brass.add("#fff394", 0, 1.48, 0.064, 0.105, 0.225, 0.106, flame, -0.16);
  const torch = brass.finish(),
    count = compact ? 8 : 12;
  const flames = new T.InstancedMesh(torch.geometry, torch.material, count);
  const light = new T.InstancedMesh(
    new T.PlaneGeometry(3.8, 3.8),
    halo("#ff9d38"),
    count,
  );
  flames.frustumCulled = light.frustumCulled = false;
  flames.instanceMatrix.setUsage(T.DynamicDrawUsage);
  light.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(flames);
  if (!software) root.add(light);
  const matrix = new T.Matrix4();
  function update(d: number, night: number, calm: boolean) {
    const offset = (d + 2) % 12;
    light.visible = night > 0.005;
    light.material.opacity =
      night * (calm ? 1 : 0.95 + 0.05 * Math.sin(d * 0.64));
    for (let i = 0; i < count; i++) {
      const x = (i % 2 ? 1 : -1) * 3.56,
        z = offset - 12 * (i >> 1);
      flames.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
      if (light.visible && !software)
        light.setMatrixAt(i, matrix.makeTranslation(x, 1.54, z + 0.14));
    }
    flames.instanceMatrix.needsUpdate = true;
    if (light.visible && !software) light.instanceMatrix.needsUpdate = true;
  }
  return { root, update };
}

export function atmosphere(
  compact: boolean,
  software: boolean,
  baked: T.MeshBasicMaterial[],
) {
  const lights = torches(compact, software);
  let last = -1,
    lastBackdrop = -1;
  const tint = new T.Color();
  function update(
    d: number,
    fog: T.Fog,
    sun: T.DirectionalLight,
    ambient: T.HemisphereLight,
    rim: T.DirectionalLight,
    calm: boolean,
  ) {
    // Keep the day cycle until the climb, then hold the mountain in twilight.
    const climb = transition(d, c.sinaiStart);
    const cycle = T.MathUtils.lerp(
        Math.min(d / c.phaseMetres, 2.99),
        2.31,
        climb,
      ),
      i = Math.floor(cycle) % 3;
    const a = phases[i],
      b = phases[(i + 1) % 3],
      t = T.MathUtils.smoothstep(cycle % 1, 0, 1);
    const night = i === 1 ? t : i === 2 ? 1 - t : 0;
    if (last === d) return;
    last = d;
    const crossing = transition(d, c.seaStart) - climb;
    lights.root.visible = crossing < 1;
    if (lights.root.visible) {
      lights.root.position.y = -2 * crossing;
      lights.update(d, night * (1 - crossing), calm);
    }
    fog.color.lerpColors(a.fog, b.fog, t);
    sun.color.lerpColors(a.key, b.key, t);
    sun.intensity = T.MathUtils.lerp(a.sun, b.sun, t);
    ambient.color.lerpColors(a.sky, b.sky, t);
    ambient.groundColor.lerpColors(a.ground, b.ground, t);
    ambient.intensity = T.MathUtils.lerp(a.ambient, b.ambient, t);
    rim.intensity = 1.12 - 0.58 * night;
    tint.lerpColors(a.tint, b.tint, t);
    for (const mat of baked) mat.color.copy(tint);
    // The transparent Three.js canvas exposes the CSS sky. Fade prepainted
    // layers instead of repainting a sky texture on the GPU each frame.
    const backdrop = Math.round(cycle * 200);
    if (backdrop === lastBackdrop) return;
    lastBackdrop = backdrop;
    const dusk = i === 0 ? t : i === 1 ? 1 : 0;
    const sky = document.getElementById("day-sky");
    if (sky) {
      sky.style.setProperty("--dusk", dusk.toFixed(3));
      sky.style.setProperty("--night", night.toFixed(3));
    }
    if (software) {
      const canvas = document.querySelector<HTMLCanvasElement>(
        ".game-canvas canvas",
      );
      if (canvas)
        canvas.style.filter =
          night > 0.001
            ? "brightness(" +
              (1 - night * 0.38).toFixed(3) +
              ") hue-rotate(" +
              (-14 * night).toFixed(1) +
              "deg)"
            : "";
    }
  }
  return { root: lights.root, update };
}

const hues = { magnet: "#21e4eb", faith: "#ffc543", blessing: "#db85ff" };
const cores = { magnet: "#086e85", faith: "#b45812", blessing: "#7522ab" };
function orb(type: Power, software: boolean) {
  const group = new T.Group(),
    color = hues[type];
  const basic = new T.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const jewel = batch(basic),
    badge = batch(basic);
  const ring = new T.TorusGeometry(0.46, 0.029, 5, 24);
  jewel.add(
    cores[type],
    0,
    0,
    0,
    0.39,
    0.39,
    0.39,
    new T.IcosahedronGeometry(1, 1),
  );
  jewel.add(color, 0, 0, 0, 1, 1, 1, ring);
  jewel.add(
    "#fff2ad",
    0,
    0.46,
    0,
    0.067,
    0.094,
    0.067,
    new T.OctahedronGeometry(),
  );
  const white = "#fffae6";
  if (type === "faith") {
    const s = new T.Shape();
    s.moveTo(0, -0.24);
    s.quadraticCurveTo(-0.21, -0.13, -0.19, 0.16);
    s.lineTo(0, 0.23);
    s.lineTo(0.19, 0.16);
    s.quadraticCurveTo(0.21, -0.13, 0, -0.24);
    badge.add(white, 0, 0, 0.406, 1, 1, 1, new T.ShapeGeometry(s));
    badge.add(cores.faith, 0, 0.014, 0.415, 0.048, 0.27, 0.01);
    badge.add(cores.faith, 0, 0.07, 0.415, 0.17, 0.048, 0.01);
  } else if (type === "magnet") {
    badge.add(
      white,
      0,
      0,
      0.408,
      1,
      1,
      1,
      new T.TorusGeometry(0.14, 0.046, 5, 12, Math.PI),
      Math.PI,
    );
    for (const sign of [-1, 1]) {
      badge.add(white, 0.14 * sign, 0.05, 0.408, 0.088, 0.12, 0.06);
      badge.add("#ff6860", 0.14 * sign, 0.17, 0.408, 0.088, 0.09, 0.06);
    }
  } else {
    for (let i = -1; i <= 1; i++)
      badge.add(white, -0.105, 0.157 * i, 0.408, 0.185, 0.059, 0.025);
    for (const sign of [-1, 1]) {
      badge.add(
        white,
        -0.105 + 0.067 * sign,
        0.076 * sign,
        0.408,
        0.052,
        0.158,
        0.025,
      );
      badge.add(
        white,
        0.135,
        0,
        0.408,
        0.055,
        0.228,
        0.025,
        undefined,
        sign * 0.71,
      );
    }
  }
  const gem = jewel.finish();
  group.add(gem, badge.finish());
  if (!software) {
    const aura = new T.Mesh(new T.PlaneGeometry(2.3, 2.3), halo(color));
    aura.position.z = -0.05;
    group.add(aura);
  }
  return { group, gem };
}
// Spawns are separated by three rest sections per type, beyond the six-row pool.
export function orbPool(software: boolean) {
  const root = new T.Group();
  const pool = {
    magnet: orb("magnet", software),
    faith: orb("faith", software),
    blessing: orb("blessing", software),
  };
  for (const k of powers) root.add(pool[k].group);
  function reset() {
    for (const k of powers) pool[k].group.visible = false;
  }
  function place(kind: Power, x: number, z: number, d: number, calm: boolean) {
    const { group, gem } = pool[kind];
    group.visible = true;
    group.position.set(
      x,
      (kind === "faith" ? 2.18 : 1.22) +
        (calm ? 0 : 0.085 * Math.sin(d * 0.26)),
      z,
    );
    gem.rotation.z = calm ? 0 : d * 0.18;
    gem.rotation.y = calm ? 0 : 0.52 * Math.sin(d * 0.19);
  }
  return { root, reset, place };
}
