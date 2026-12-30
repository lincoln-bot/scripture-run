import { phone, phoneParticles } from "./performance";
import type { Run } from "./game";
import * as T from "three";
import { config as c } from "./config";
export const reduceMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
);

// Recycle both effects in two draws. The meshes shrink to zero as particles expire.
function pool(gold: boolean) {
  const life = gold ? c.burstLife : c.dustLife;
  const items = Array.from(
    {
      length: phone ? (gold ? phoneParticles.sparks : phoneParticles.dust) : 48,
    },
    () => ({
      age: life,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      r: 0,
    }),
  );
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
  const tint = new Float32Array(mesh.geometry.attributes.position.count * 3);
  for (let i = 0; i < tint.length; i += 3) mesh.material.color.toArray(tint, i);
  mesh.geometry.setAttribute("color", new T.BufferAttribute(tint, 3));
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const m = new T.Object3D();
  let cursor = 0;
  function fire(x: number, y: number, count = gold ? 12 : 18) {
    const scatter = count > 24;
    const trail = count <= 4;
    count = Math.min(count, items.length);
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
      if (trail) {
        p.vx *= 0.32;
        p.vy *= 0.52;
        p.vz += 2;
        p.r *= 0.48;
      }
      if (scatter) {
        p.vx *= 1.55;
        p.vy = 1.4 + Math.sin(a) * 4.6;
        p.r *= 1.32;
      }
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
  let lastPaint = -Infinity,
    pulseDue = false;
  const pulseIds = ["coins", "score"];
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
    now: number,
    running: boolean,
    reset: boolean,
  ) {
    if (reset || !running) {
      lastPaint = -Infinity;
      pulseDue = false;
    }
    if (!running) return false;
    pulseDue ||= picked;
    if (now - lastPaint < 100) return false;
    const points = document.getElementById("score");
    if (!points) return false;
    lastPaint = now;
    if (pulseDue && !reduceMotion.matches) {
      pulseDue = false;
      for (const id of pulseIds) {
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
    const value = String(score);
    if (points.textContent !== value) {
      points.textContent = value;
      points.closest(".ledger")?.classList.toggle("long-run", score >= 100000);
    }
    return true;
  }
  function badge(id: string, label: string) {
    let last = -1,
      el: HTMLElement | null = null;
    return (value: number, multiplier = 0) => {
      if (!el?.isConnected) {
        el = document.getElementById(id);
        last = -1;
      }
      if (!el || last === value) return;
      last = value;
      el.hidden = !value;
      if (value)
        el.textContent =
          label + value + (multiplier ? " · " + multiplier + "×" : "s");
    };
  }
  const chain = badge("chain", "✦ "),
    magnet = badge("magnet", "Magnet "),
    faith = badge("faith", "Shield "),
    blessing = badge("blessing", "2× coins ");
  function rewards(run: Run) {
    chain(run.streak, run.multiplier);
    magnet(Math.ceil(run.magnet));
    faith(Math.ceil(run.faith));
    blessing(Math.ceil(run.blessing));
  }
  return { sparks, dust, counters, rewards };
}
