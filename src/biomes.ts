import * as T from "three";
import { batch } from "./models";
import { config as c } from "./config";

export function transition(d: number, start: number) {
  return T.MathUtils.smoothstep(
    d,
    start - c.transition / 2,
    start + c.transition / 2,
  );
}

// The end columns of each sheet repeat exactly at the next 24 m seam.
function water(compact: boolean) {
  const geometry = new T.BufferGeometry(),
    xyz: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const cols = compact ? 16 : 32;
  const shades = [
    "#e1ffff",
    "#19ccda",
    "#0869af",
    "#00457e",
    "#007db9",
    "#25cfdf",
    "#a9ffff",
    "#ffffff",
  ].map((v) => new T.Color(v));
  for (const side of [-1, 1]) {
    const base = xyz.length / 3;
    for (let j = 0; j < shades.length; j++) {
      for (let i = 0; i <= cols; i++) {
        const a = (i / cols) * Math.PI * 2;
        const swell = Math.sin(a * 3 + j * 0.87) + 0.5 * Math.cos(a * 5 - j);
        const x = 4.43 + 0.32 * swell + 0.8 * Math.sin(j * 0.55);
        xyz.push(
          side * x,
          [-0.3, 0.34, 1.7, 4, 6.4, 8, 8.62, 8.79][j] +
            swell * (j < 2 ? 0.11 : 0.39),
          (-24 * i) / cols,
        );
        const tint = 0.9 + 0.22 * swell + 0.12 * Math.sin(7 * a + j);
        const col = shades[j];
        rgb.push(col.r * tint, col.g * tint, col.b * tint);
        if (i < cols && j < shades.length - 1) {
          const p = base + j * (cols + 1) + i,
            q = p + cols + 1;
          indices.push(p, p + 1, q, q, p + 1, q + 1);
        }
      }
    }
  }
  // Wisps of foam on the inside of the wave, batched into the same draw.
  for (const side of [-1, 1])
    for (let i = 0; i < (compact ? 32 : 58); i++) {
      const z = -0.6 - ((i * 7.38) % 22),
        y = 0.65 + ((i * 1.791) % 5.8);
      const x = side * (4.03 + 0.24 * Math.sin(i));
      const base = xyz.length / 3,
        l = 0.16 + (i % 7) * 0.08;
      xyz.push(x, y, z, x, y + 0.034, z - l, x, y + 0.12, z + 0.56);
      rgb.push(0.33, 0.93, 1, 0.05, 0.45, 0.67, 0.16, 0.77, 0.94);
      indices.push(base, base + 1, base + 2);
    }
  geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  const material = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  material.forceSinglePass = true;
  return new T.Mesh(geometry, material);
}
export function landscapes(compact: boolean) {
  const sea = water(compact);
  const ground = batch(
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  ground.add(
    "#da995c",
    0,
    0.006,
    -12,
    6.6,
    1,
    24,
    new T.PlaneGeometry(1, 1, 8, 24).rotateX(-Math.PI / 2),
  );
  const fleck = new T.PlaneGeometry().rotateX(-Math.PI / 2);
  const rock = batch(),
    basalt = new T.DodecahedronGeometry();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = -1.5 - i * 3,
        h = 5 + 2 * Math.cos(i * 4 + side);
      rock.add(
        i % 2 ? "#583b52" : "#3c324b",
        side * 7.5,
        h * 0.35,
        z,
        3,
        h,
        3.2,
        basalt,
        0.14 * side,
        i,
      );
      rock.add("#965044", side * 5.77, 0.5, z, 1.9, 1.65, 2, basalt, 0.16, i);
    }
    for (let i = 0; i < 18; i++) {
      ground.add(
        i % 3 ? "#dc995a" : "#ffda87",
        side * (0.38 + ((i * 1.57) % 2.73)),
        0.012,
        -0.6 - i * 1.31,
        0.09 + (i % 4) * 0.1,
        1,
        0.075,
        fleck,
      );
    }
  }
  const sand = ground.finish(),
    cliff = rock.finish();
  // Bake soft wind ripples into the sand once, without a texture or shader pass.
  const pos = sand.geometry.getAttribute("position"),
    color = sand.geometry.getAttribute("color");
  for (let i = 0; i < 8 * 24 * 6; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const edge = Math.abs(x) / 3.3;
    const light =
      0.98 -
      0.26 * edge ** 3 +
      0.07 * Math.sin(x * 1.7 + (Math.PI * z) / 2) +
      0.04 * Math.cos(2 * x - (Math.PI * z) / 3);
    color.setXYZ(
      i,
      color.getX(i) * light,
      color.getY(i) * light,
      color.getZ(i) * light,
    );
  }
  const group = new T.Group();
  group.add(sand, sea, cliff);
  return group;
}
export function specials() {
  const steel = "#46233a",
    gold = "#ffae19";
  const barrel = batch(),
    drum = new T.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2);
  barrel.add("#ad5127", 0, 0, 0, 0.56, 0.56, 1.17, drum);
  for (const z of [-0.44, 0.44])
    barrel.add(steel, 0, 0, z, 0.59, 0.59, 0.11, drum);
  barrel.add("#ffb750", 0, 0, 0.59, 0.48, 0.48, 0.03, drum);
  for (const x of [-0.21, 0, 0.21])
    barrel.add("#8d431c", x, 0, 0.61, 0.029, 0.83, 0.025);
  const ramp = batch(new T.MeshBasicMaterial({ vertexColors: true }));
  const tilt = 0.255;
  ramp.add("#ae5c0d", 0, 0.26, 1, 1.8, 0.16, 2.25, undefined, 0, 0, tilt);
  for (const side of [-1, 1]) {
    ramp.add(
      gold,
      0.84 * side,
      0.35,
      1,
      0.16,
      0.16,
      2.28,
      undefined,
      0,
      0,
      tilt,
    );
    for (let i = 0; i < 3; i++)
      ramp.add(
        "#fff685",
        0.32 * side,
        0.58 - i * 0.15,
        0.45 + i * 0.57,
        0.83,
        0.065,
        0.2,
        undefined,
        0,
        -side * 0.47,
        tilt,
      );
  }
  ramp.add(gold, 0, 0.27, 0, 1.82, 0.59, 0.13);
  return { ramp: ramp.finish(), barrel: barrel.finish() };
}
