import { portal } from "./portal";
import { safeStorage } from "./utils/safeStorage";
import { trialFx } from "./trialFx";
import { phone, phoneParticles, motionBudget } from "./performance";
import { faithFx, syncPowerHUD } from "./faithFx";
import { signatures } from "./data/characters";
import "./faith.css";
import { rival, finishArch } from "./finishArch";
import { LeaderboardModal } from "./components/LeaderboardModal";
import { GameOverModal } from "./components/GameOverModal";
import React, { useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { create } from "zustand";
import * as T from "three";
import { config as c } from "./config";
import { feedback, reduceMotion } from "./feedback";
import { specials, transition } from "./biomes";
import {
  barrelX,
  coinLead,
  coinLift,
  coinsPerRow,
  kinds,
  type Action,
} from "./game";
import { Icon, Gallery, Settings } from "./interface";
import { runners, type Runner } from "./roster";
import { sound, remember } from "./sound";
import { usePair, useArt, Renderer, dust } from "./art";
import { track } from "./track";
import { coin, obstacle } from "./models";
import "@fontsource/cinzel/latin-900.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import "./portrait.css";
import "./leaderboard.css";
import { InstallButton } from "./components/InstallButton";
import { bindSwipes } from "./swipe";
import { passProgress } from "./pass";
import { pursuit } from "./pursuit";
import { Session } from "./session";
import { atmosphere, orbPool } from "./atmosphere";
import { shadeStreet } from "./mobile";
import { softwareRenderer } from "./compat";
// Let the playable scene finish before Workbox starts fetching the offline library.
function enableOffline() {
  if (
    !portal &&
    import.meta.env.PROD &&
    !("scriptureAndroid" in window) &&
    "serviceWorker" in navigator
  ) {
    try {
      navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .catch(() => {});
    } catch {
      // Some privacy modes block access to the worker API itself.
    }
  }
}
const android = /Android/i.test(navigator.userAgent);
const mobile = android || matchMedia("(pointer: coarse)").matches;
const maxDpr = Math.min(
  window.devicePixelRatio || 1,
  phone ? 1 : mobile ? 1.25 : 1.5,
);
function showNumber(id: string, value: number) {
  const el = document.getElementById(id);
  if (!el) return;
  const next = String(value);
  if (el.textContent !== next) el.textContent = next;
}
const standalone = !!window.scriptureModels;
const safe =
  standalone || new URLSearchParams(location.search).get("safe") === "1";
function createRenderer(options: T.WebGLRendererParameters) {
  const canvas = options.canvas as HTMLCanvasElement;
  if (safe) return softwareRenderer(canvas);
  let context;
  try {
    context = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      powerPreference: "default",
    });
  } catch {
    return softwareRenderer(canvas);
  }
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
function buzz(duration: number) {
  if (sound.vibration && android && navigator.vibrate && !document.hidden)
    navigator.vibrate(duration);
}
const game = new Session(
  safeStorage,
  (name) => {
    if (name === "trip") buzz(c.tripBuzz);
    sound.effect(name);
    window.dispatchEvent(new Event(name));
  },
  () => useGame.setState((s) => ({ revision: s.revision + 1 })),
);
// Temporary recovery for a missing optional model. Leave saved ownership intact.
if (standalone && new URLSearchParams(location.search).has("starter"))
  game.runner = runners[0];
function activateShield() {
  if (game.activateShield()) {
    sound.effect("dome");
    buzz(45);
  }
}
function activateFaith() {
  if (game.active && game.run.events.activate()) {
    sound.effect("power");
    buzz(35);
  }
}
let previous = performance.now();
function pause(value: boolean) {
  previous = performance.now();
  game.pause(value);
}
// Account for the fraction of a frame since the clock last rendered.
function answer(index: number) {
  if (
    game.paused ||
    game.resumeLeft ||
    game.phase !== "quiz" ||
    game.selected !== null
  )
    return;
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
  const trials = trialFx();
  scene.add(trials.root);
  const powers = faithFx();
  scene.add(powers.root);
  const arch = finishArch();
  if (arch) scene.add(arch.mesh);
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 20),
    new T.MeshBasicMaterial({
      color: phone ? "#241523" : "#632f32",
      depthWrite: !phone,
      transparent: true,
      opacity: 0.41,
    }),
  );
  if (software) {
    const colors = new Float32Array(
      shadow.geometry.attributes.position.count * 3,
    );
    const tone = new T.Color("#ad7858");
    for (let i = 0; i < colors.length; i += 3) tone.toArray(colors, i);
    shadow.geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  }
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.54, 0.32, 1);
  const chaserShadow = shadow.clone();
  chaserShadow.material = shadow.material.clone();
  chaserShadow.material.opacity = software ? 1 : phone ? 0.35 : 0.3;
  const footprints = phone
    ? new T.InstancedMesh(
        shadow.geometry,
        chaserShadow.material,
        game.run.rows.length * 3,
      )
    : null;
  if (footprints) {
    footprints.frustumCulled = false;
    footprints.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(footprints);
  }
  const stamp = new T.Object3D();
  stamp.rotation.x = -Math.PI / 2;
  const blocks = kinds.map(obstacle),
    token = coin(compact);
  for (const block of blocks) block.castShadow = block.receiveShadow = true;
  const motes = dust();
  const tokens = new T.InstancedMesh(
    token.geometry,
    token.material,
    game.run.rows.length * (coinsPerRow + 9),
  );
  tokens.frustumCulled = false;
  tokens.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const transform = new T.Object3D();
  const fx = feedback();
  scene.add(fx.dust.mesh, fx.sparks.mesh, motes);
  path.root.add(tokens);

  const special = specials();
  const rows = game.run.rows.map(() => {
    const group = new T.Group();
    const props = [0, 1, 2].map((i) =>
      blocks.map((m) => {
        const a = m.clone();
        a.position.x = (i - 1) * c.lane;
        a.updateMatrix();
        a.matrixAutoUpdate = false;
        group.add(a);
        return a;
      }),
    );
    path.root.add(group);
    const barrel = special.barrel.clone(),
      ramp = special.ramp.clone();
    group.add(barrel, ramp);
    return { group, props, barrel, ramp };
  });
  const baked = compact && !software ? shadeStreet(path.root) : [];
  const sky = atmosphere(compact, software, baked),
    orbs = orbPool(software);
  scene.add(sky.root, orbs.root);
  scene.add(shadow, chaserShadow);
  return {
    scene,
    arch,
    powers,
    trials,
    shadow,
    chaserShadow,
    footprints,
    stamp,
    sky,
    orbs,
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
  const previewAngle = useRef(0);

  const roll = useRef(0);
  const lastRun = useRef(game.run);
  const quality = useRef({ frames: 0, total: 0 });
  const meter = useRef({ frames: 0, total: 0 });

  const art = useArt();
  const {
    scene,
    arch,
    powers,
    trials,
    shadow,
    chaserShadow,
    footprints,
    stamp,
    sky,
    orbs,
    path,
    rows,
    motes,
    tokens,
    transform,
    fx,
  } = useMemo(() => world(art), [art]);
  // Renderer draws at priority 1. Signal readiness only after its first pass.
  const presented = useRef(false);
  useFrame(() => {
    if (presented.current) return;
    presented.current = true;
    onReady(true);
  }, 2);
  const cam = useRef<T.PerspectiveCamera>(null!);
  const sun = useRef<T.DirectionalLight>(null!),
    rim = useRef<T.DirectionalLight>(null!),
    ambient = useRef<T.HemisphereLight>(null!),
    fog = useRef<T.Fog>(null!);
  useFrame(({ gl, size, setDpr, viewport }) => {
    const now = performance.now();
    const elapsed = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (document.hidden || game.paused) return;
    const dt = motionBudget(elapsed);
    const before = game.run;
    const { scrolls, torches, survivors, smashed } = before.events;
    const cleared = before.trial.cleared;
    const oldDistance = before.distance;
    const prevPhase = game.phase,
      closeCalls = before.closeCalls;
    const activations = before.activations,
      shatters = before.shatters,
      step = Math.floor(before.distance / c.footSpacing);
    const landings = before.landings,
      coins = before.coins,
      jumps = before.jumps,
      slide = before.slide;
    if (game.active || (phone && game.phase === "menu")) {
      if (diagnostics && game.active) {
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
      } else if (
        !art.software &&
        stats.frames >= (phone ? 12 : mobile ? 24 : 90)
      ) {
        const average = stats.total / stats.frames;
        const max = phone && low ? 0.82 : low ? Math.min(1, maxDpr) : maxDpr,
          min = Math.min(max, low ? (mobile ? 0.5 : 0.72) : 0.85);
        // Respond to missed frames quickly. Require sustained headroom to
        // grow the buffer, since each resize costs a GPU allocation.
        if (average >= 0.02 || stats.frames >= 120 || viewport.dpr >= max) {
          const change =
            average > 0.04
              ? -0.23
              : average > 0.02
                ? -0.12
                : average < 0.017
                  ? 0.04
                  : 0;
          const next = Math.max(min, Math.min(max, viewport.dpr + change));
          if (next !== viewport.dpr) setDpr(next);
          stats.total = 0;
          stats.frames = 0;
        }
      }
    }
    if (!game.active) {
      meter.current.frames = meter.current.total = 0;
      if (!phone || game.phase !== "menu")
        quality.current.frames = quality.current.total = 0;
    }

    game.advance(game.active ? motionBudget(elapsed) : elapsed);
    if (game.resumeLeft) {
      showNumber("resume-count", Math.ceil(game.resumeLeft));
      return;
    }
    if (before.closeCalls > closeCalls) {
      const el = document.getElementById("close-call");
      if (el) {
        el.getAnimations?.().forEach((anim) => anim.cancel());
        el.animate?.(
          reduceMotion.matches
            ? [{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }]
            : [
                { opacity: 1, translate: "0 12px" },
                { opacity: 1, translate: "0 -12px" },
                { opacity: 0, translate: "0 -52px" },
              ],
          { duration: 950, easing: "ease-out" },
        );
      }
    }
    if (before.coins > coins) sound.effect("coin", before.streak);
    if (before.activations !== activations) {
      sound.effect("power");
      buzz(c.powerBuzz);
    }
    if (before.shatters !== shatters) sound.effect("shatter");
    if (before.jumps !== jumps) sound.effect("jump");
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
    if (fx.counters(game.score, picked, now, active, reset))
      showNumber("distance", Math.floor(d));
    path.update(d, calm);
    sky.update(d, fog.current, sun.current, ambient.current, rim.current, calm);
    if (active) {
      fx.rewards(run);
      syncPowerHUD(
        run,
        game.progress.scrolls,
        game.progress.torches,
        scrolls,
        torches,
        survivors,
        smashed,
        shatters,
      );
    }
    trials.update(run.trial, active, calm);
    powers.update(run, phase !== "menu" && phase !== "gameOver");
    if (active && game.tutorial) {
      const hint = document.getElementById("swipe-coach");
      if (hint) {
        const i = Math.max(0, Math.ceil((d - c.firstRow) / c.rowSpacing)),
          row = run.rows[i];
        const ahead = c.firstRow + i * c.rowSpacing - d;
        const need =
          i < 3 &&
          ahead > 0 &&
          ahead < 15 &&
          row.blocks[run.lane + 1] &&
          !run.move;
        const dir = !need
          ? ""
          : row.blocks[run.lane + 1] === "pillar"
            ? run.lane === -1
              ? "right"
              : "left"
            : i === 0 && run.y === 0
              ? "up"
              : i === 1 && !run.slide
                ? "down"
                : "";
        const now =
          !!dir &&
          ahead <
            run.speed * (dir === "up" ? 0.33 : dir === "down" ? 0.42 : 0.67);
        if (hint.dataset.dir !== dir || hint.dataset.now !== String(now)) {
          hint.dataset.dir = dir;
          hint.dataset.now = String(now);
          hint.hidden = !dir;
          const label =
            dir === "up"
              ? "↑  Swipe Up"
              : dir === "down"
                ? "↓  Swipe Down"
                : dir === "right"
                  ? "Swipe Right →"
                  : run.lane === 1
                    ? "← Swipe Left"
                    : "← Swipe Left / Right";
          hint.textContent = label + (now ? "  ·  Now!" : "");
        }
        if (i >= 3) game.tutorial = false;
      }
    }
    const stride = Math.floor(d / c.footSpacing);
    if (!calm) {
      if (before.landings !== landings) fx.dust.fire(run.x, 0.06);
      if (picked) fx.sparks.fire(run.x, run.pickupY);
      if (
        active &&
        !run.events.lift &&
        stride !== step &&
        run.y === 0 &&
        !run.slide
      )
        fx.dust.fire(run.x + (stride % 2 ? 0.14 : -0.14), 0.09, low ? 2 : 4);
      if (
        before.trial.cleared > cleared ||
        before.activations !== activations ||
        before.events.smashed > smashed ||
        before.events.survivors > survivors
      )
        fx.sparks.fire(run.x, 1, 20);
      if (before.shatters !== shatters || (active && prevPhase === "countdown"))
        fx.sparks.fire(run.x, 1.04, 36);
    }
    if (rival && oldDistance <= rival.target && d > rival.target) {
      if (!calm) fx.sparks.fire(run.x, run.y + 1.2, 48);
      sound.effect("correct");
      const toast = document.getElementById("rival-win");
      if (toast)
        toast.animate?.(
          [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }],
          { duration: 2400 },
        );
    }
    fx.dust.update(dt, reset);
    fx.sparks.update(dt, reset);
    const ability = run.events;
    const elevation = Math.max(run.y, ability.lift);
    const approach = pursuit(
      phase,
      remaining,
      run.shield,
      game.revives,
      ability.surge || ability.surgeAtCrash,
    );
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
      ? c.fov -
        (calm ? 0 : 4 * ability.intensity) +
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
      elevation * 0.1 +
      Math.max(0, elevation - c.height) * 0.85 +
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
      racing
        ? -c.pitch - crane * 0.104
        : -0.145 -
            portrait * T.MathUtils.clamp((750 - size.height) / 3200, 0, 0.08),
      0,
      roll.current + shake * 0.14,
    );
    scene.visible = !preview;
    const portraitGallery = preview && size.height >= size.width;
    const galleryScale = portraitGallery
      ? T.MathUtils.clamp(size.height / 580, 1.02, 1.38)
      : size.height < 550
        ? 1.38
        : 1.55;
    if (preview) {
      camera.position.set(
        0,
        portraitGallery
          ? T.MathUtils.clamp(1.7 * galleryScale, 1.8, 2.14)
          : size.height < 550
            ? 2.48
            : 2.74,
        7.25,
      );
      camera.fov = 52;
      camera.rotation.x = -0.124;
      previewAngle.current += dt * 0.92;
    }
    camera.updateProjectionMatrix();
    arch?.update(d, active, camera);

    if (footprints) footprints.count = 0;
    tokens.count = 0;
    orbs.reset();
    for (let i = 0; i < rows.length; i++) {
      const { group, props, barrel, ramp } = rows[i];
      const row = run.rows[i];
      const gap = d - row.z;
      if (row.power && gap < c.powerReach && gap > (art.compact ? -43 : -63))
        orbs.place(row.power, (row.trail - 1) * c.lane, gap, d, calm);
      // Retract the solid obstacles through the pavement immediately after
      // clearance. Limit foreground travel independently of running speed.
      const progress = passProgress(gap, run.velocity);

      group.visible = progress < 1 && gap > (art.compact ? -47 : -69);
      if (group.visible) {
        group.position.set(
          0,
          -2.25 * progress,
          Math.min(gap, c.hitDepth + 0.24),
        );
        ramp.visible = row.ramp;
        ramp.position.x = (row.trail - 1) * c.lane;
        barrel.visible =
          row.rolling >= 0 && row.blocks[row.rolling] === "barrel";
        if (barrel.visible) {
          const x = barrelX(row, -gap);
          barrel.position.set(x, 0.58, 0);
          barrel.rotation.z = -x / 0.58;
        }
        for (let j = 0; j < props.length; j++) {
          if (footprints && row.blocks[j]) {
            const radius =
              (row.blocks[j] === "pillar" ? 0.8 : 0.94) * (1 - progress);
            stamp.position.set(
              row.rolling === j ? barrel.position.x : (j - 1) * c.lane,
              0.032,
              group.position.z,
            );
            stamp.scale.set(radius, radius * 0.68, 1);
            stamp.updateMatrix();
            footprints.setMatrixAt(footprints.count++, stamp.matrix);
          }
          const lane = props[j];
          for (let k = 0; k < lane.length; k++)
            lane[k].visible = row.rolling !== j && row.blocks[j] === kinds[k];
        }
      }
      if (row.gold)
        for (let j = 0; j < 9; j++) {
          if (!(row.gold & (1 << j))) continue;
          const z = gap + 3 * Math.floor(j / 3);
          if (z < (art.compact ? -43 : -65) || z > c.pickup) continue;
          const pull = run.magnet
            ? T.MathUtils.smoothstep(z, -run.magnetRange, -c.pickup)
            : 0;
          transform.scale.setScalar(1.15);
          transform.position.set(
            T.MathUtils.lerp(((j % 3) - 1) * c.lane, run.x, pull),
            1.22 +
              0.16 * Math.sin(time * 5 + j) +
              pull * elevation +
              (row.harvest ? Math.max(0, -z - 28) * 0.31 : 0),
            z,
          );
          transform.rotation.y = time * 4 + j * 0.72;
          transform.updateMatrix();
          tokens.setMatrixAt(tokens.count++, transform.matrix);
        }
      for (let j = 0; j < coinsPerRow; j++) {
        const lead = coinLead(row, j),
          z = gap + lead;
        if (row.coins & (1 << j) || z < (art.compact ? -43 : -63)) continue;
        const scale = 1 - passProgress(z, run.velocity, c.pickup);
        if (!scale) continue;
        const pull =
          row.pulling & (1 << j)
            ? T.MathUtils.smoothstep(z, -run.magnetRange, -c.pickup)
            : 0;
        transform.scale.setScalar(scale);
        transform.position.set(
          T.MathUtils.lerp((row.trail - 1) * c.lane, run.x, pull),
          c.coinHeight +
            T.MathUtils.lerp(coinLift(row, lead), elevation, pull) +
            pull * (1 - pull) * 1.8 +
            0.052 * Math.sin(time * 3 + j),
          Math.min(z, c.pickup),
        );
        transform.rotation.y = time * 3.4 + j * 0.36;
        transform.updateMatrix();
        tokens.setMatrixAt(tokens.count++, transform.matrix);
      }
    }
    if (footprints) {
      footprints.visible = footprints.count > 0;
      if (footprints.visible) footprints.instanceMatrix.needsUpdate = true;
    }
    tokens.instanceMatrix.needsUpdate = true;
    const ember = transition(d, c.sinaiStart);
    motes.visible = !low || ember > 0;
    if (motes.visible) {
      motes.geometry.setDrawRange(
        0,
        phone ? phoneParticles.embers : low ? 48 : 220,
      );
      motes.material.size = 0.034 + 0.045 * ember;
      motes.material.opacity = (low ? ember : 1) * 0.78;
      motes.material.color.setRGB(1, 0.77 - 0.55 * ember, 0.4 - 0.37 * ember);
      motes.position.set(
        Math.sin(time) * 0.68,
        Math.sin(time * 0.6) * 0.22,
        d % 26,
      );
      const pos = motes.geometry.getAttribute("position");
      for (let i = 0; i < motes.geometry.drawRange.count; i++) {
        if (ember && active && !calm)
          pos.setY(i, (pos.getY(i) + dt * (0.4 + (i % 5) * 0.2)) % 5);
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
      elevation * (1 - T.MathUtils.smoothstep(dropOnHit, 0, 0.19)),
      0,
    );
    hero.body.rotation.y = preview
      ? Math.PI + Math.sin(previewAngle.current) * 0.65
      : 0;
    const gold =
      !preview && ability.active === "Samson" ? ability.intensity : 0;
    hero.golden(gold);
    hero.body.scale.setScalar(preview ? galleryScale : 1 + gold * 0.54);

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
    hero.body.rotation.z = bankAngle.current;
    if (active && run.landings !== landings) landing.current = 0.14;
    else landing.current = Math.max(0, landing.current - dt);
    const motion =
      phase === "caught" || phase === "gameOver"
        ? "caught"
        : phase === "stumbling" || phase === "quiz"
          ? "stumble"
          : !active
            ? "idle"
            : ability.lift > 0
              ? "jump"
              : run.slide > 0 || run.drop > 0
                ? "slide"
                : run.air >= 0
                  ? "jump"
                  : landing.current > 0
                    ? "land"
                    : "run";
    const pose =
      motion === "jump"
        ? ability.lift > 0
          ? 0.21
          : run.air
        : motion === "slide"
          ? run.drop > 0
            ? 0
            : c.slide - run.slide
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
    if (phase !== "quiz")
      hero.animate(motion, dt, run.velocity, d, impactTime ?? pose);
    shadow.position.set(run.x, 0.037, 0);
    shadow.material.opacity = art.software
      ? 1 / (1 + elevation)
      : (phone || low ? 0.35 : 0.17) / (1 + elevation);

    giant.body.visible = approach >= 0;
    chaserShadow.visible = giant.body.visible && runner.asset !== "Wave";
    if (!giant.body.visible) {
      chaseSide.current = run.x < -0.5 ? 1 : -1;
      chaseX.current = run.x;
    }
    if (giant.body.visible) {
      const humanoid = runner.asset === "Goliath",
        horse = runner.asset === "Chariot" || runner.asset === "Pharaoh",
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
      chaserShadow.position.copy(giant.body.position);
      chaserShadow.position.y = 0.036;
      chaserShadow.scale.set(humanoid ? 0.63 : 1.16, humanoid ? 0.38 : 0.65, 1);
      giant.body.rotation.y =
        side * (humanoid ? 0.35 + 0.51 * grab : (wave ? 0.36 : 0.57) * grab);
      if (phase !== "quiz")
        giant.animate(
          phase === "caught"
            ? "caught"
            : phase === "countdown"
              ? "idle"
              : "run",
          dt,
          run.velocity,
          undefined,
          phase === "caught" ? impactTime : undefined,
        );
    }
    const bar = document.getElementById("bar");
    if (bar && selected === null)
      bar.style.transform = "scaleX(" + remaining / game.quizDuration + ")";
    const shield = document.getElementById("shield");
    if (shield) shield.hidden = run.shield <= 0;
    showNumber("coins", phase === "menu" ? game.bank : run.coins);
    if (phase === "quiz") showNumber("seconds", Math.ceil(remaining));
    if (phase === "countdown")
      showNumber("count", Math.ceil((3 * remaining) / c.countdown));
  });
  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault near={0.08} far={95} />
      <fog
        ref={fog}
        attach="fog"
        args={["#ffb377", 11, art.compact ? 47 : 74]}
      />
      <hemisphereLight ref={ambient} args={["#ffece5", "#ffb482", 1.63]} />
      <directionalLight
        ref={sun}
        castShadow={!mobile && !low}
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
        ref={rim}
        position={[-6, 4, 4]}
        intensity={1.12}
        color="#ffe4d9"
      />
      <primitive object={scene} />
      <primitive object={hero.body} />
      <primitive object={giant.body} />
      <Renderer low={low} game={game} hero={hero.body} />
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
function revealGame(ready: boolean) {
  document.documentElement.dataset.ready = String(ready);
  document.getElementById("root")!.toggleAttribute("inert", !ready);
}
function App() {
  const [loaded, setLoaded] = React.useState(false);
  const [recover, setRecover] = React.useState(false);
  function recoverGraphics() {
    if (recover) return;
    if (!game.paused) pause(true);
    setLoaded(false);
    setLow(true);
    setRecover(true);
  }
  React.useLayoutEffect(() => {
    revealGame(loaded);
    if (loaded) {
      const id = window.setTimeout(enableOffline, 1200);
      return () => window.clearTimeout(id);
    }
  }, [loaded]);
  const [low, setLow] = React.useState(() => {
    const preference = safeStorage.getItem("covenant.low");
    return safe || preference === "1" || (phone && preference === null);
  });

  useGame();
  const [panel, show] = React.useState<
    "settings" | "gallery" | "leaderboard" | null
  >(null);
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
  const surface = useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    if (!loaded || (!playing && !preview)) return;
    return bindSwipes(
      surface.current!,
      (action) => {
        if (preview) {
          if (action === "left" || action === "right")
            move(action === "left" ? 1 : -1);
        } else game.input(action);
      },
      activateFaith,
    );
  }, [playing, preview, loaded]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      const buttonSpace =
        e.code === "Space" &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(":focus-visible");
      if (e.code.startsWith("Arrow") || (e.code === "Space" && !buttonSpace))
        e.preventDefault();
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
      if (
        !e.repeat &&
        (e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight")
      )
        activateShield();
      if (e.code === "KeyF") activateFaith();
      if (actions[e.code] && game.active) {
        e.preventDefault();
        game.input(actions[e.code]);
      }
    }
    function blur() {
      sound.background(true);
      if (!game.paused) pause(true);
    }
    function visibility() {
      if (document.hidden || !document.hasFocus()) blur();
      else sound.background(false);
    }
    window.addEventListener("focus", visibility);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", key);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", visibility);
    };
  }, [panel, loaded]);

  return (
    <main
      ref={surface}
      data-phase={phase}
      data-paused={paused}
      className="fixed inset-0 overflow-hidden select-none"
    >
      <div
        id="day-sky"
        className={preview ? "studio" : "sky"}
        aria-hidden="true"
      >
        <div className="dusk" />
        <div className="night" />
      </div>
      <Canvas
        shadows={mobile || low ? false : "percentage"}
        className="game-canvas"
        dpr={
          phone
            ? low
              ? 0.82
              : 1
            : low
              ? Math.min(maxDpr, mobile ? 0.72 : 1)
              : maxDpr
        }
        key={recover ? "recovery" : "initial"}
        gl={
          recover
            ? (options) => softwareRenderer(options.canvas as HTMLCanvasElement)
            : createRenderer
        }
        onCreated={({ gl }) => {
          if (phone && !("software" in gl)) {
            gl.shadowMap.enabled = false;
          }
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            recoverGraphics();
          });
          if (android && !("software" in gl)) {
            gl.debug.onShaderError = recoverGraphics;
            gl.domElement.addEventListener("renderfailed", recoverGraphics, {
              once: true,
            });
          }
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
              <div aria-label="Gold shekels">
                <span className="stat-title">Shekels</span>
                <i />
                <span id="coins">{run.coins}</span>
              </div>
              <div aria-label="Distance">
                <span className="stat-title">Distance</span>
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
        {(ready || paused) && !preview && (
          <button
            className="round track-skip ml-auto"
            aria-label="Next Track"
            title="Next Track"
            onClick={() => sound.nextTrack()}
          >
            <Icon name="skip" />
          </button>
        )}
        <button
          aria-label={sound.muted ? "Unmute" : "Mute"}
          className={(ready || paused) && !preview ? "round" : "round ml-auto"}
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
      <div role="status" className="song-toast" id="song-toast" hidden />
      {playing && (
        <div className="reward-strip">
          <span id="chain" hidden />
          <span id="magnet" hidden />
          <span id="faith" hidden />
          <span id="blessing" hidden />
        </div>
      )}
      {playing && (
        <div className="studio-hints">
          {game.tutorial && <div id="swipe-coach" hidden />}
          <div id="close-call">+{c.closePoints} Close Call!</div>
        </div>
      )}
      {playing && (
        <>
          <button
            id="shield-stock"
            title="Shield of Faith (E / Shift)"
            onClick={activateShield}
          >
            <span aria-hidden="true">🛡️</span>
            <strong id="stock-count">×{game.run.shields}</strong>
          </button>
          <button
            id="faith-power"
            aria-label={"Faith power · " + signatures[runner.name][0]}
            onClick={activateFaith}
          >
            <span>
              Faith<strong id="faith-level">0%</strong>
            </span>
            <small>{signatures[runner.name][0]}</small>
          </button>
          <div id="trial-alert" role="alert" />
          <div id="surge-warning" role="alert" />
          <div id="faith-toast" role="status" />
        </>
      )}
      {diagnostics && playing && <output id="performance">fps …</output>}
      {playing && (
        <div id="shield" hidden={run.shield <= 0} className="notice">
          ✦ Protected ✦
        </div>
      )}
      {rival && playing && (
        <div id="rival-label" hidden>
          {rival.rival}’s Record · {rival.target}m
        </div>
      )}
      {rival && <div id="rival-win">⚔️ CHALLENGE BEATEN!</div>}
      {panel === "leaderboard" ? (
        <LeaderboardModal close={close} />
      ) : panel === "settings" ? (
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
            <h1>
              {ready ? (
                <>
                  Scripture <span>Run</span>
                </>
              ) : (
                "Paused"
              )}
            </h1>
            {ready ? (
              <div className="menu-actions">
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
                <button
                  className="choose board-button"
                  onClick={() => show("leaderboard")}
                >
                  🏆 Leaderboard
                </button>
                {!portal && <InstallButton />}
              </div>
            ) : (
              <div className="sub">
                {runner.name} · {2 - game.revives} revives left
              </div>
            )}
            {ready && rival && (
              <div className="rival-banner">
                ⚔️ {rival.rival} challenged you to beat {rival.target}m!
              </div>
            )}
          </div>
          <footer
            className={
              ready ? "signed-menu absolute w-full" : "absolute w-full"
            }
          >
            <button
              className="start pointer-events-auto"
              disabled={!loaded}
              onClick={() => (ready ? game.start() : pause(false))}
            >
              <span>
                <svg width="20" height="22" viewBox="0 0 20 22">
                  <path d="M2 1L19 11L2 21Z" fill="currentColor" />
                </svg>
                {ready ? "Play" : "Resume"}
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
            <div className="swipe">← → Change lanes · ↑ Jump · ↓ Slide</div>
            {ready && (
              <div className="signature">
                Made by Lincoln Runatsa <span aria-hidden="true">✦</span>{" "}
                {portal ? (
                  "@lincolnrunatsa"
                ) : (
                  <a
                    href="https://www.instagram.com/lincolnrunatsa/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Lincoln Runatsa on Instagram"
                  >
                    @lincolnrunatsa
                  </a>
                )}
              </div>
            )}
          </footer>
        </section>
      ) : game.resumeLeft > 0 ? (
        <div className="call" id="resume-count">
          {Math.ceil(game.resumeLeft)}
        </div>
      ) : phase === "quiz" && q ? (
        <div className="veil">
          <article className="card quiz-card" aria-live="polite">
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
        <GameOverModal game={game} />
      ) : null}
    </main>
  );
}
class StartupGuard extends React.Component<React.PropsWithChildren> {
  state = { error: false };
  componentDidCatch() {
    if (android && !standalone) {
      location.replace("./android.html?starter=1");
      return;
    }
    revealGame(true);
  }
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="loading">
        Game could not load.{" "}
        <a href={standalone ? "./android.html?starter=1" : "./android.html"}>
          {standalone ? "Restart with David" : "Open Android version"}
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
