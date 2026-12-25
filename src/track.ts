import * as T from "three";
import { town, road, junction } from "./models";
import type { Turns } from "./turns";
const half = Math.PI / 2;
// Each straight is tiled between the two 5-unit aprons. Reuse nearby tiles
// only, with a small uniform length adjustment to close the last seam.
export function track(
  paving: T.MeshStandardMaterial,
  walls: T.MeshStandardMaterial,
) {
  const root = new T.Group();
  const tile = road(paving),
    houses = town(walls),
    corner = junction(paving, walls);
  const roads = Array.from({ length: 15 }, () => tile.clone());
  const towns = Array.from({ length: 8 }, () => houses.clone());
  root.add(...roads, ...towns, corner.group);
  let ri = 0,
    ti = 0;
  function straight(
    x: number,
    z: number,
    dir: number,
    length: number,
    along: number,
  ) {
    const span = length - 10;
    const n = Math.max(1, Math.round(span / 24)),
      step = span / n;
    const m = Math.max(1, Math.round((length - 44) / 48)),
      block = (length - 44) / m;
    function place(obj: T.Group, u: number, scale: number) {
      obj.visible = true;
      obj.position.set(x + dir * u, 0, dir ? z : z - u);
      obj.rotation.y = -dir * half;
      obj.scale.z = scale;
    }
    for (let i = 0; i < n; i++) {
      const u = 5 + i * step;
      if (u + step < along - 13 || u > along + 78) continue;
      place(roads[ri++], u, step / 24);
    }
    for (let i = 0; i < m; i++) {
      const u = 22 + i * block;
      if (u + block < along - 14 || u > along + 78) continue;
      place(towns[ti++], u, block / 48);
    }
  }
  let center = 0,
    choice = 0,
    radius = 0;
  function update(turns: Turns, d: number) {
    center = turns.center;
    radius = turns.radius;
    choice = turns.choice || turns.exit;
    const delta = d - center;
    const t = T.MathUtils.clamp((delta + radius) / (2 * radius), 0, 1);
    const angle = half * t;
    const x =
      delta < -radius
        ? 0
        : delta > radius
          ? choice * delta
          : choice * radius * (1 - Math.cos(angle));
    const z =
      delta < -radius
        ? -delta
        : delta > radius
          ? 0
          : radius * (1 - Math.sin(angle));
    // Rotate the course about the runner. Rebase to a fresh local -Z axis
    // once the previous intersection is behind the camera.
    const yaw = choice * half * t * t * (3 - 2 * t);
    root.rotation.y = yaw;
    root.position.set(
      -x * Math.cos(yaw) - z * Math.sin(yaw),
      0,
      x * Math.sin(yaw) - z * Math.cos(yaw),
    );
    corner.group.visible = delta > -79;
    ri = ti = 0;
    straight(0, center - turns.start, 0, center - turns.start, d - turns.start);
    for (const arm of corner.arms) {
      arm.sign.visible = turns.accepts(arm.side);
      arm.barrier.visible = !arm.sign.visible;
      if (corner.group.visible && arm.sign.visible)
        straight(0, 0, arm.side, turns.end - center, Math.max(0, delta));
    }
    for (; ri < roads.length; ri++) roads[ri].visible = false;
    for (; ti < towns.length; ti++) towns[ti].visible = false;
    return choice * Math.sin(Math.PI * t);
  }
  function place(obj: T.Object3D, d: number, lane: number, y: number) {
    const u = d - center;
    if (u <= -radius || !choice) {
      obj.position.set(lane, y, -u);
      obj.rotation.y = 0;
    } else if (u >= radius) {
      obj.position.set(choice * u, y, choice * lane);
      obj.rotation.y = -choice * half;
    } else {
      const a = (half * (u + radius)) / (2 * radius);
      const r = radius - choice * lane;
      obj.position.set(
        choice * (radius - r * Math.cos(a)),
        y,
        radius - r * Math.sin(a),
      );
      obj.rotation.y = -choice * a;
    }
  }
  return { root, update, place };
}
