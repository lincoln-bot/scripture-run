import * as T from "three";
import { town, road, junction } from "./models";
import { config as c } from "./config";
import type { Turns } from "./turns";
const half = Math.PI / 2;
// Each straight is tiled between the two 5-unit aprons. Reuse nearby tiles
// only, with a small uniform length adjustment to close the last seam.
export function track(
  paving: T.MeshStandardMaterial,
  walls: T.MeshStandardMaterial,
  compact = false,
) {
  const root = new T.Group();
  const tile = road(paving, compact),
    houses = town(walls, compact),
    corner = junction(paving, walls);
  const reach = compact ? 49 : 78;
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
      if (u + step < along - 13 || u > along + reach) continue;
      place(roads[ri++], u, step / 24);
    }
    for (let i = 0; i < m; i++) {
      const u = 22 + i * block;
      if (u + block < along - 14 || u > along + reach) continue;
      place(towns[ti++], u, block / 48);
    }
  }
  let center = 0,
    choice = 0,
    radius = 0,
    shift = 0;
  function update(turns: Turns, d: number) {
    radius = turns.radius;
    choice = turns.plant === null ? 0 : turns.choice;
    // Keep the incoming street and end wall fixed. The exit follows the
    // possible planting point inside the apron until the direction locks.
    const back = turns.center - d;
    const unlocked = turns.plant === null;
    shift = unlocked
      ? T.MathUtils.clamp(turns.at - d, 0, c.maxSpeed * c.turnWindow)
      : turns.center - turns.pivot;
    center = turns.center - shift;
    const delta = d - center;
    const a = half * T.MathUtils.clamp((delta + radius) / (2 * radius), 0, 1);
    const x = unlocked
      ? 0
      : choice * (delta > radius ? delta : radius * (1 - Math.cos(a)));
    const z = unlocked
      ? back
      : shift + (delta > radius ? 0 : radius * (1 - Math.sin(a)));
    const yaw = turns.cameraYaw;
    root.rotation.y = yaw;
    root.position.set(
      -x * Math.cos(yaw) - z * Math.sin(yaw),
      0,
      x * Math.sin(yaw) - z * Math.cos(yaw),
    );
    corner.group.visible = back < reach + 1;
    const reveal = T.MathUtils.smoothstep(
      c.turnReaction +
        0.09 -
        back /
          Math.min(
            c.maxSpeed,
            Math.sqrt(c.startSpeed ** 2 + 2 * c.acceleration * d),
          ),
      0,
      0.08,
    );
    corner.approach.position.z = shift;
    corner.glimpse(reveal);
    ri = ti = 0;
    straight(
      0,
      turns.center - turns.start,
      0,
      turns.center - turns.start - 14,
      d - turns.start,
    );
    for (const arm of corner.arms) {
      arm.sign.visible = turns.accepts(arm.side);
      arm.barrier.visible = !arm.sign.visible;
      if (corner.group.visible && arm.sign.visible)
        straight(
          0,
          shift,
          arm.side,
          turns.end - center - 14,
          Math.max(0, delta),
        );
    }
    for (; ri < roads.length; ri++) roads[ri].visible = false;
    for (; ti < towns.length; ti++) towns[ti].visible = false;
    return turns.turning
      ? choice * Math.sin(Math.PI * Math.min(1, turns.elapsed / c.turnCamera))
      : 0;
  }
  function place(obj: T.Object3D, d: number, lane: number, y: number) {
    const u = d - center;
    if (u <= -radius || !choice) {
      obj.position.set(lane, y, shift - u);
      obj.rotation.y = 0;
    } else if (u >= radius) {
      obj.position.set(choice * u, y, shift + choice * lane);
      obj.rotation.y = -choice * half;
    } else {
      const a = (half * (u + radius)) / (2 * radius);
      const r = radius - choice * lane;
      obj.position.set(
        choice * (radius - r * Math.cos(a)),
        y,
        shift + radius - r * Math.sin(a),
      );
      obj.rotation.y = -choice * a;
    }
  }
  return { root, update, place };
}
