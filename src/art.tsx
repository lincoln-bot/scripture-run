import { phone, phoneParticles } from "./performance";
import { warmScene } from "./mobile";
import { useMemo, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import * as T from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { config } from "./config";
import type { Runner } from "./roster";
import type { Session } from "./session";

declare global {
  interface Window {
    scriptureModels?: Record<string, string>;
  }
}
const assets = {
  walls: "sandstone_blocks_05",
  road: "cobblestone_floor_01",
};
export function useArt() {
  const gl = useThree((s) => s.gl);
  const software = "software" in gl;
  const compact = software || phone;

  const maps = useTexture(
    software
      ? []
      : [assets.walls, assets.road].flatMap((k) =>
          (compact ? ["diff"] : ["diff", "nor_gl", "rough"]).map(
            (type) => "./art/" + k + "_" + type + ".webp",
          ),
        ),
  );
  return useMemo(() => {
    function stone(i: number) {
      const [map = new T.Texture(), normalMap, roughnessMap] = maps.slice(
        i,
        i + (compact ? 1 : 3),
      );
      for (const t of [map, normalMap, roughnessMap]) {
        if (!t) continue;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = compact ? 1 : 4;
        t.needsUpdate = true;
      }
      map.colorSpace = T.SRGBColorSpace;
      const m = new T.MeshStandardMaterial({
        map,
        normalMap: normalMap ?? null,
        roughnessMap: roughnessMap ?? null,
        vertexColors: true,
        normalScale: new T.Vector2(0.68, 0.68),
      });
      return m;
    }
    return {
      compact,
      software,
      walls: stone(0),
      paving: stone(compact ? 1 : 3),
    };
  }, maps);
}

export function usePair(runner: Runner) {
  const folder =
    useThree((s) => "software" in s.gl) ||
    phone ||
    import.meta.env.VITE_COMPACT_EXPORT === "true"
      ? "./models/compact/"
      : "./models/";
  const [hero, chaser] = useGLTF([
    window.scriptureModels?.[runner.name] ?? folder + runner.name + ".glb",
    window.scriptureModels?.[runner.asset] ??
      (runner.asset === "Goliath" ? folder : "./art/") + runner.asset + ".glb",
  ]);
  return useMemo(
    () => ({
      hero: actor(hero, 1),
      giant: pursuitGroup(chaser, runner.asset),
    }),
    [hero, chaser, runner],
  );
}
// One GLB per pursuit. The second rig shares geometry and has an independent skeleton.
function pursuitGroup(
  model: Parameters<typeof actor>[0],
  asset: Runner["asset"],
) {
  if (
    asset === "Goliath" ||
    asset === "Wave" ||
    asset === "Chariot" ||
    asset === "Lions"
  )
    return actor(
      model,
      { Goliath: 1.15, Wave: 0.58, Chariot: 0.61, Lions: 0.67 }[asset],
    );
  const body = new T.Group(),
    carts = asset === "Pharaoh";
  const second = clone(model.scene) as T.Group;
  const left = actor(model, carts ? 0.47 : 0.94);
  const right = actor(
    { scene: second, animations: model.animations },
    carts ? 0.47 : 0.94,
  );
  left.body.position.set(carts ? -0.64 : -0.49, 0, 0);
  right.body.position.set(carts ? 0.64 : 0.49, 0, carts ? 0.66 : 0.34);
  body.add(left.body, right.body);
  const fire =
    asset === "Royal"
      ? new T.InstancedMesh(
          new T.OctahedronGeometry(),
          new T.MeshBasicMaterial({
            color: 0xff8122,
            transparent: true,
            opacity: 0.72,
          }),
          phone ? 8 : 24,
        )
      : null;
  if (fire) {
    fire.frustumCulled = false;
    body.add(fire);
  }
  const spark = new T.Object3D();
  let time = 0;
  function animate(
    name: Motion,
    dt: number,
    speed: number,
    distance?: number,
    poseTime?: number,
  ) {
    left.animate(name, dt, speed, distance, poseTime);
    right.animate(name, dt, speed * 0.965, distance, poseTime);
    if (!fire) return;
    time += dt;
    for (let i = 0; i < fire.count; i++) {
      const t = (time * 1.5 + i * 0.379) % 1;
      spark.position.set(
        (i % 2 ? 0.49 : -0.49) + Math.sin(i * 7.3) * 0.31,
        0.12 + t * 0.82,
        0.18 + t * 0.94 + (i % 2) * 0.34,
      );
      spark.scale.set(0.043, 0.125, 0.04).multiplyScalar(1 - t);
      spark.rotation.x = 0.42;
      spark.updateMatrix();
      fire.setMatrixAt(i, spark.matrix);
    }
    fire.instanceMatrix.needsUpdate = true;
  }
  return { body, animate };
}
type Motion = "idle" | "run" | "slide" | "jump" | "caught" | "stumble" | "land";
function actor(
  model: { scene: T.Group; animations: T.AnimationClip[] },
  scale: number,
) {
  const body = new T.Group();
  const rig = model.scene;

  const surfaces = new Set<T.MeshStandardMaterial | T.MeshLambertMaterial>();
  let lastGold = 0;
  function golden(amount: number) {
    if (lastGold === amount) return;
    lastGold = amount;
    for (const m of surfaces)
      m.emissive.setRGB(amount * 0.95, amount * 0.45, 0.015 * amount);
  }
  rig.scale.setScalar(scale);
  rig.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.castShadow = true;
      if (phone && m.material instanceof T.MeshStandardMaterial) {
        m.material = new T.MeshLambertMaterial({
          vertexColors: m.material.vertexColors,
          color: m.material.color,
          side: m.material.side,
          map: m.material.map,
        });
      }
      if (m.material.emissive) surfaces.add(m.material);
      m.frustumCulled = false;
    }
  });
  body.add(rig);
  const mixer = new T.AnimationMixer(rig);
  const actions = new Map(
    model.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
  );
  let current: T.AnimationAction | undefined;
  function animate(
    name: Motion,
    dt: number,
    speed: number,
    distance?: number,
    poseTime?: number,
  ) {
    const action = actions.get(name)!;
    if (action !== current) {
      const blend =
        name === "slide"
          ? 0.035
          : name === "land" || name === "jump"
            ? 0.045
            : 0.092;
      current?.fadeOut(blend);
      action.reset();
      if (name !== "run" && name !== "idle") {
        action.setLoop(T.LoopOnce, 1);
        action.clampWhenFinished = true;
        if (name === "caught" || name === "stumble")
          action.setDuration(
            name === "stumble" ? config.stumble : config.caught,
          );
      }
      if (current) action.fadeIn(blend);
      action.play();
      current = action;
    }
    if (name === "run" && distance !== undefined) {
      action.timeScale = 0;
      action.time = (distance / 6.4) % 1;
    } else if (poseTime !== undefined) {
      action.timeScale = 0;
      const duration = action.getClip().duration;
      action.time = Math.min(
        duration,
        name === "caught" ? (poseTime * duration) / config.caught : poseTime,
      );
    } else if (name === "run")
      action.timeScale = (speed / 6.4) * action.getClip().duration;
    mixer.update(dt);
  }
  return { body, animate, golden };
}
export function dust() {
  const points = new Float32Array(3 * (phone ? phoneParticles.embers : 220));
  for (let i = 0; i < points.length; i += 3) {
    points[i] = (Math.random() - 0.5) * 12;
    points[i + 1] = Math.random() * 5;
    points[i + 2] = -Math.random() * 26;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(points, 3));
  return new T.Points(
    g,
    new T.PointsMaterial({
      color: 0xffe3a2,
      size: 0.034,
      transparent: true,
      opacity: 0.68,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
}

// One HDR scene pass and a soft highlight filter. Preserve the transparent sky.
export function Renderer({
  game,
  low,
  hero,
}: {
  game: Session;
  low: boolean;
  hero: T.Group;
}) {
  const last = useRef({
    frozen: false,
    phase: game.phase,
    paused: false,
    low,
    w: 0,
    h: 0,
  });
  const warm = useRef({ hero: null as T.Group | null, low });

  const gl = useThree((s) => s.gl);
  const { target, quad, size } = useMemo(() => {
    const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
    const size = new T.Vector2();
    const quad = new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms: { frame: { value: target.texture }, size: { value: size } },
        vertexShader:
          "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `
 uniform sampler2D frame;uniform vec2 size;varying vec2 v;
 void main(){
 vec4 base=texture2D(frame,v);
 vec3 bloom=vec3(0.);
 for(int i=0;i<12;i++){
 float a=float(i)*2.4;
 vec2 offset=vec2(cos(a),sin(a))*(1.+float(i)*.54)/size;
 vec3 s=texture2D(frame,v+offset).rgb;
 bloom+=max(s-.91,0.);
 }
 gl_FragColor=vec4(base.rgb+bloom*.032,base.a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
      }),
    );
    return { target, quad, size };
  }, []);
  useEffect(
    () => () => {
      target.dispose();
      quad.material.dispose();
      quad.dispose();
    },
    [target, quad],
  );
  useFrame(({ scene, camera }) => {
    gl.getDrawingBufferSize(size);
    // Leave the last frame on screen when only the HTML timer changes.
    const frozen =
      game.paused || game.phase === "quiz" || game.phase === "gameOver";
    const frame = last.current;
    if (
      frozen &&
      frame.frozen &&
      frame.phase === game.phase &&
      frame.paused === game.paused &&
      frame.low === low &&
      frame.w === size.x &&
      frame.h === size.y
    )
      return;
    frame.frozen = frozen;
    frame.phase = game.phase;
    frame.paused = game.paused;
    frame.low = low;
    frame.w = size.x;
    frame.h = size.y;
    if ("software" in gl) {
      if (warm.current.hero !== hero) {
        gl.compile(scene, camera);
        warm.current.hero = hero;
      }
      gl.render(scene, camera);
      return;
    }
    try {
      if (!low) {
        target.setSize(size.x, size.y);
        gl.setRenderTarget(target);
      }
      if (warm.current.hero !== hero || warm.current.low !== low) {
        if (phone) warmScene(gl, scene, camera);
        else gl.compile(scene, camera);
        warm.current.hero = hero;
        warm.current.low = low;
      }
      if (low) {
        gl.render(scene, camera);
        return;
      }
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      quad.render(gl);
    } catch (error) {
      if (!/Android/i.test(navigator.userAgent)) throw error;
      // A thrown driver error otherwise stops Fiber's entire animation loop.
      gl.domElement.dispatchEvent(new Event("renderfailed"));
    }
  }, 1);
  return null;
}
