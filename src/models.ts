import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { config as c } from "./config";
import type { Kind } from "./game";
const material = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
});
const cube = new T.BoxGeometry(),
  ball = new T.DodecahedronGeometry(),
  tube = new T.CylinderGeometry(1, 1, 1, 12),
  cone = new T.CylinderGeometry(0.72, 1, 1, 8);
const gold = "#ffba38",
  wood = "#954327",
  dark = "#4b2630",
  jade = "#087779",
  sand = "#e3a075",
  cream = "#ffdb98";
function batch() {
  const parts: T.BufferGeometry[] = [];
  function add(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    g: T.BufferGeometry = cube,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    const a = g.index ? g.toNonIndexed() : g.clone();
    a.scale(w, h, d).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    const colors = new Float32Array(a.attributes.position.count * 3),
      col = new T.Color(color);
    for (let i = 0; i < colors.length; i += 3) col.toArray(colors, i);
    a.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(a);
  }
  return { add, finish: () => new T.Mesh(mergeGeometries(parts), material) };
}
export function road() {
  const { add: b, finish } = batch();
  b("#ac775d", 0, -0.18, -12, 7.6, 0.28, 24);
  for (let i = 0; i < 16; i++) {
    const z = -0.75 - i * 1.5;
    for (let j = -1; j <= 1; j++) {
      b(
        ["#edbc86", "#f4c994", "#efbf8f", "#e9b884"][
          (i * 7 + j * j + i * j + 4) % 4
        ],
        j * c.lane,
        -0.068,
        z,
        c.lane - 0.023,
        0.14,
        1.473,
      );
    }
    for (const s of [-1, 1]) {
      b("#fff0bb", s * c.lane * 0.5, 0.01, z, 0.068, 0.01, 0.83);
      b("#9f5941", s * 3.16, 0.01, z, 0.09, 0.014, 1.51);
      b(cream, s * 3.05, 0.01, z, 0.035, 0.015, 1.51);
      b(i % 2 ? sand : "#f7bd81", s * 3.57, 0.06, z, 0.65, 0.28, 1.47);
      b("#b46a52", s * 3.82, -2, z, 0.28, 4, 1.5);
      if (i % 3 === 1) {
        b(sand, s * 3.59, 0.39, z, 0.62, 0.6, 0.74);
        b(cream, s * 3.59, 0.72, z, 0.7, 0.1, 0.81);
      }
    }
  }
  return finish();
}
export function town() {
  const { add: b, finish } = batch();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const z = -i * 4.8,
        x = s * (8 + Math.sin(i * 5 + s) * 1.5),
        h = 1.5 + Math.sin(i * 3.7 + s) * 1.8;
      b(i % 2 ? sand : "#ffce92", x, h - 5, z, 4, 10, 4.7);
      b("#c57550", x, h, z, 4.15, 0.3, 4.82);
      for (let a = -2; a <= 2; a++)
        b(sand, x - s * 1.8, h + 0.32, z + a * 0.94, 0.46, 0.43, 0.52);
      for (let a = -1; a <= 1; a++)
        b("#633644", x - s * 2, h - 1.1, z + a * 1.34, 0.04, 1, 0.49);
      b("#c68066", s * 14, h - 2, z, 6, 12, 4.8);
      if (i % 2) b("#e48150", s * 14, h + 4, z, 2.6, 2.3, 2.6, ball);
      if (i % 3 === 0) {
        const px = s * 5.6,
          H = 4.6 + i * 0.16;
        b("#915036", px, -1, z, 0.24, H * 2 + 2, 0.24, cone, s * 0.085);
        for (let a = 0; a < 10; a++) {
          const r = a * 2.4,
            L = 1.35 + (a % 3) * 0.26;
          b(
            ["#276458", "#52904f", "#829848"][a % 3],
            px - s * 0.46 + Math.cos(r) * L * 0.71,
            H + 0.1,
            z - Math.sin(r) * L * 0.71,
            L,
            0.22,
            0.47,
            ball,
            0.38 - (a % 4) * 0.21,
            r,
          );
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const x = s * 3.68,
        z = -6 - i * 24;
      b(wood, x, 2.73, z, 0.085, 5.4, 0.085);
      b(gold, x, 5.48, z, 0.14, 0.24, 0.14, ball);
      b(wood, x + s * 0.63, 5.16, z, 1.56, 0.08, 0.08);
      const X = x + s * 0.66;
      b(jade, X, 3.94, z, 1.03, 2.38, 0.06);
      b(jade, X, 2.77, z, 0.73, 0.73, 0.05, cube, 0.785);
      for (const p of [-1, 1])
        b(gold, X + p * 0.45, 3.97, z + 0.04, 0.026, 2.31, 0.03);
      b(gold, X, 3.86, z + 0.05, 0.52, 0.52, 0.02, cube, 0.785);
      b(jade, X, 3.86, z + 0.07, 0.32, 0.32, 0.02, cube, 0.785);
      b(gold, X, 3.86, z + 0.09, 0.14, 0.14, 0.02, cube, 0.785);
    }
  }
  return finish();
}
export function obstacle(k: Kind) {
  const { add: b, finish } = batch();
  b("#bc8059", 0, 0.024, 0, 0.88, 0.02, 0.59, tube);
  if (k === "barrel") {
    b("#a23a17", 0, 0.57, 0, 0.55, 1.13, 0.55, tube);
    for (const y of [0.16, 0.94]) b(dark, 0, y, 0, 0.57, 0.13, 0.57, tube);
    b("#ffb044", 0, 1.14, 0, 0.49, 0.04, 0.49, tube);
  } else if (k === "cart") {
    b(wood, 0, 0.65, 0, 1.53, 0.79, 0.96);
    for (const s of [-1, 1]) {
      b(dark, s * 0.74, 0.4, 0, 0.41, 0.2, 0.41, tube, 1.57);
      b("#ec9b47", 0, 0.65, 0.51, 1.42, 0.1, 0.06, cube, s * 0.43);
    }
  } else if (k === "pillar") {
    b("#b76044", 0, 1.58, 0, 1.24, 3.15, 1.1);
    for (const y of [0.24, 2.98]) b(cream, 0, y, 0, 1.54, 0.42, 1.32);
    for (const y of [0.55, 2.68]) b(dark, 0, y, 0, 1.33, 0.13, 1.18);
    b(dark, 0, 1.6, 0.56, 0.72, 0.72, 0.04, cube, 0.785);
    b(gold, 0, 1.6, 0.59, 0.46, 0.46, 0.04, cube, 0.785);
  } else {
    for (const s of [-1, 1])
      b(
        k === "arch" ? sand : wood,
        s * 0.953,
        1.36,
        0,
        k === "arch" ? 0.235 : 0.09,
        2.72,
        0.27,
      );
    b(k === "arch" ? sand : "#ac2330", 0, 1.91, 0, 1.98, 1.45, 0.34);
    b(gold, 0, 1.22, 0, 2, 0.085, 0.39);
    for (const s of [-1, 1])
      b("#fff2bb", s * 0.2, 1.78, 0.19, 0.55, 0.13, 0.07, cube, s * 0.55);
    if (k === "arch") b(cream, 0, 2.68, 0, 2.15, 0.23, 0.49);
  }
  return finish();
}
export function coin() {
  const { add: b, finish } = batch();
  b("#f3970b", 0, 0, 0, 0.292, 0.105, 0.292, tube, 0, 0, 1.57);
  for (const s of [-1, 1]) {
    b("#ffdf39", 0, 0, s * 0.057, 0.26, 0.025, 0.26, tube, 0, 0, 1.57);
    b("#d77a0c", 0, 0, s * 0.075, 0.215, 0.215, 0.021, cube, 0.785);
    b("#fff796", 0, 0, s * 0.09, 0.135, 0.135, 0.02, cube, 0.785);
  }
  return new T.Mesh(
    finish().geometry,
    new T.MeshBasicMaterial({ vertexColors: true }),
  );
}
export function david() {
  const { add: b, finish } = batch(),
    skin = "#bc623d",
    hair = "#38202a",
    red = "#cb2431";
  b("#fff0c7", 0, 1, 0, 0.36, 0.7, 0.246, cone);
  b("#ffe2a6", 0, 0.77, 0, 0.394, 0.28, 0.28, cone);
  b(wood, 0, 0.9, 0, 0.354, 0.14, 0.27, tube);
  b("#77332a", 0, 1.15, 0.209, 0.115, 0.67, 0.08, cube, -0.77);
  b(wood, 0.26, 0.89, 0.22, 0.16, 0.16, 0.105, ball);
  b(gold, 0.26, 0.9, 0.324, 0.06, 0.055, 0.03);
  b(skin, 0, 1.59, 0, 0.316, 0.34, 0.308, ball);
  b(hair, 0, 1.73, 0.04, 0.377, 0.35, 0.349, ball);
  for (let i = 0; i < 14; i++)
    b(
      i % 3 ? hair : "#51272a",
      Math.cos(i * 2.4) * 0.27,
      1.68 + 0.134 * Math.sin(i * 4),
      Math.sin(i * 2.4) * 0.26 + 0.04,
      0.156,
      0.16,
      0.151,
      ball,
    );
  b(red, 0, 1.376, 0, 0.375, 0.134, 0.339, ball);
  b("#f33b27", 0, 1.433, 0.026, 0.369, 0.085, 0.337, ball);
  const body = finish();
  const tail = batch();
  tail.add(red, -0.29, -0.16, 0, 0.24, 0.69, 0.055, cube, -0.94);
  tail.add("#ec3324", -0.68, -0.32, 0.015, 0.49, 0.192, 0.05, cube, 0.1);
  tail.add(gold, -0.826, -0.335, 0.05, 0.047, 0.192, 0.018, cube, 0.1);
  const scarf = tail.finish();
  scarf.position.set(-0.13, 1.4, 0.3);
  body.add(scarf);
  const limbs = [];
  for (const s of [-1, 1]) {
    const leg = batch(),
      arm = batch();
    leg.add(skin, 0, -0.29, 0, 0.113, 0.58, 0.12, tube);
    leg.add(wood, 0, -0.502, 0, 0.126, 0.24, 0.13, tube);
    leg.add(dark, 0, -0.6, -0.046, 0.137, 0.105, 0.204, ball);
    arm.add(skin, 0, -0.198, 0, 0.098, 0.435, 0.11, tube);
    arm.add("#ffe8ae", 0, -0.056, 0, 0.154, 0.22, 0.16, cone);
    arm.add(wood, 0, -0.41, -0.029, 0.104, 0.16, 0.112, tube, 0, 0, 0.57);
    arm.add(skin, 0, -0.49, -0.102, 0.114, 0.131, 0.122, ball);
    const l = leg.finish(),
      a = arm.finish();
    l.position.set(s * 0.154, 0.65, 0);
    a.position.set(s * 0.33, 1.28, 0);
    limbs.push(l, a);
    body.add(l, a);
  }
  return { body, limbs, scarf };
}

// Temporary bronze helmet, crest and scale armor for the pursuing giant.
export function goliath() {
  const { add: b, finish } = batch();
  const bronze = "#ad6835",
    steel = "#384453";
  b(steel, 0, 1.35, 0, 0.65, 1.24, 0.41, cone);
  for (let i = 0; i < 5; i++)
    b(
      i % 2 ? bronze : "#804329",
      0,
      1.36 + i * 0.123,
      0,
      0.57,
      0.126,
      0.416,
      tube,
    );
  b(dark, 0, 2, 0, 0.345, 0.34, 0.34, ball);
  b(bronze, 0, 2.17, 0, 0.392, 0.36, 0.39, ball);
  b(gold, 0, 2.13, 0, 0.395, 0.07, 0.394, tube);
  b("#922436", 0, 2.49, 0, 0.088, 0.194, 0.43, ball);
  b(gold, 0, 2.32, 0.28, 0.073, 0.4, 0.09, cube, 0, 0, -0.5);
  const body = finish(),
    arms = [];
  for (const s of [-1, 1]) {
    const arm = batch();
    arm.add("#844536", 0, -0.42, 0, 0.166, 0.86, 0.17, tube);
    arm.add(steel, 0, -0.6, 0, 0.186, 0.36, 0.19, tube);
    arm.add(bronze, 0, 0, 0, 0.36, 0.31, 0.425, ball);
    arm.add(gold, 0, -0.1, 0, 0.343, 0.07, 0.413, tube);
    const m = arm.finish();
    m.position.set(s * 0.61, 1.82, 0);
    arms.push(m);
    body.add(m);
  }
  return { body, arms };
}
