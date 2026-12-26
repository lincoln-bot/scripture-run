import * as T from "three";
import { config as c } from "./config";
export const reduceMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
);

// Recycle both effects in two draws. The meshes shrink to zero as particles expire.
function pool(gold: boolean) {
  const life = gold ? c.burstLife : c.dustLife;
  const items = Array.from({ length: 48 }, () => ({
    age: life,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    r: 0,
  }));
  const mesh = new T.InstancedMesh(
    gold ? new T.OctahedronGeometry() : new T.IcosahedronGeometry(),
    new T.MeshBasicMaterial({
      color: gold ? 0xffe158 : 0xffd99f,
      transparent: true,
      opacity: gold ? 0.94 : 0.32,
      depthWrite: false,
    }),
    items.length,
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const m = new T.Object3D();
  let cursor = 0;
  function fire(x: number, y: number) {
    const count = gold ? 12 : 18;
    for (let i = 0; i < count; i++) {
      const p = items[cursor++ % items.length];
      const a = (i * Math.PI * 2) / count;
      p.age = 0;
      p.x = x;
      p.y = y;
      p.z = gold ? 0.48 : 0.25;
      p.vx = Math.cos(a) * (2 + Math.random() * 2);
      p.vy = gold ? Math.sin(a) * 3.5 + 1.6 : 0.6 + Math.random() * 1.7;
      p.vz = gold ? Math.random() * 2 : Math.sin(a) * 1.6 + 3;
      p.r = (gold ? 0.055 : 0.125) * (1 + Math.random());
    }
  }
  function update(dt: number, reset: boolean) {
    mesh.count = 0;
    for (const p of items) {
      if (reset) p.age = life;
      p.age += dt;
      if (p.age >= life) continue;
      const t = p.age / life;
      p.vy -= dt * (gold ? 7 : 3);
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      p.z += dt * p.vz;
      m.position.set(p.x, p.y, p.z);
      const r = p.r * (1 - t);
      m.scale.set(r, gold ? r * 2 : r * 0.66, r);
      m.rotation.z = gold ? -Math.atan2(p.vx, p.vy) : p.x;
      m.updateMatrix();
      mesh.setMatrixAt(mesh.count++, m.matrix);
    }
    if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
  }
  return { fire, mesh, update };
}
export function feedback() {
  const sparks = pool(true),
    dust = pool(false);
  let displayed = 0;
  const pulses = new WeakMap<HTMLElement, Animation>();
  const pulseFrames = [
    { transform: "scale(1)" },
    {
      transform: "scale(1.09)",
      color: "#fffbc4",
      textShadow: "0 0 10px #ffb72a",
    },
    { transform: "scale(1)" },
  ];
  const coinFrames = [
    pulseFrames[0],
    { ...pulseFrames[1], transform: "scale(1.32)" },
    pulseFrames[2],
  ];
  function counters(
    score: number,
    picked: boolean,
    dt: number,
    running: boolean,
  ) {
    const points = document.getElementById("score");
    if (!running || !points) {
      displayed = score;
      return;
    }
    const next = reduceMotion.matches
      ? score
      : Math.min(
          score,
          displayed + dt * Math.max(32, (score - displayed) * 24),
        );
    if (picked && !reduceMotion.matches) {
      for (const id of ["coins", "score"]) {
        const el = document.getElementById(id);
        if (!el || !el.animate) continue;
        const pulse = pulses.get(el);
        if (pulse) {
          pulse.currentTime = 0;
          pulse.play();
        } else
          pulses.set(
            el,
            el.animate(id === "score" ? pulseFrames : coinFrames, {
              duration: 1000 * c.counterTime,
              easing: "ease-out",
            }),
          );
      }
    }
    displayed = next;
    const value = String(Math.floor(next));
    if (points.textContent !== value) points.textContent = value;
  }
  return { sparks, dust, counters };
}
