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
export function batch(
  surface: T.MeshBasicMaterial | T.MeshStandardMaterial = material,
  repeat = 0,
) {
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
    if (repeat) {
      const uv = a.getAttribute("uv"),
        pos = a.getAttribute("position"),
        n = a.getAttribute("normal");
      for (let i = 0; i < uv.count; i++) {
        const u = Math.abs(n.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i);
        const v = Math.abs(n.getY(i)) > 0.5 ? -pos.getZ(i) : pos.getY(i);
        uv.setXY(i, u / repeat, v / repeat);
      }
    }
    const colors = new Float32Array(a.attributes.position.count * 3),
      col = new T.Color(color);
    for (let i = 0; i < colors.length; i += 3) col.toArray(colors, i);
    a.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(a);
  }
  return { add, finish: () => new T.Mesh(mergeGeometries(parts), surface) };
}
export function road(paving: T.MeshStandardMaterial, compact = false) {
  const pavement = batch(paving, 3);
  pavement.add("#ffeedd", 0, -0.07, -12, 6.6, 0.14, 24);

  const { add: b, finish } = batch();
  b("#ac775d", 0, -0.18, -12, 7.6, 0.28, 24);
  if (compact) {
    const paint = new T.PlaneGeometry().rotateX(-Math.PI / 2);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 16; i++)
        b(
          "#fff0bb",
          s * c.lane * 0.5,
          0.014,
          -0.75 - i * 1.5,
          0.068,
          1,
          0.83,
          paint,
        );
      b(cream, s * 3.05, 0.014, -12, 0.04, 1, 24, paint);
      b("#bd7757", s * 3.62, -1.91, -12, 0.82, 4, 24);
      b(sand, s * 3.57, 0.11, -12, 0.65, 0.19, 24);
      for (let i = 0; i < 6; i++)
        b(cream, s * 3.58, 0.31, -2 - i * 4, 0.59, 0.37, 0.71);
    }
  } else
    for (let i = 0; i < 16; i++) {
      const z = -0.75 - i * 1.5;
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
  const group = new T.Group(),
    base = pavement.finish(),
    edges = finish();
  base.receiveShadow = edges.receiveShadow = edges.castShadow = true;
  group.add(base, edges);
  return group;
}
export function town(walls: T.MeshStandardMaterial, compact = false) {
  const stone = batch(walls, 3);
  // The windows are flush with the wall. A filled arch replaces the
  // individual torus, dome, jambs and sill on small screens.
  const outline = new T.Shape();
  outline.moveTo(-0.5, -0.7);
  outline.lineTo(0.5, -0.7);
  outline.lineTo(0.5, 0.22);
  outline.absarc(0, 0.22, 0.5, 0, Math.PI, false);
  outline.closePath();
  const windowFace = new T.ShapeGeometry(outline, 3);
  const arch = new T.TorusGeometry(0.42, 0.086, 4, 9, Math.PI);
  const dome = new T.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const frond = new T.BufferGeometry();
  const leaves = [];
  const steps = compact ? 3 : 10;
  for (let i = 0; i < steps; i++) {
    const t = i / steps,
      u = (i + 1) / steps;
    const y = (v: number) => v * 1.35 - v * v * 1.66;
    const w = 0.23 * Math.sin((t + 0.04) * Math.PI);
    for (const s of [-1, 1])
      leaves.push(
        t,
        y(t),
        0,
        u,
        y(u),
        0,
        u + 0.08,
        y(u) - 0.085,
        s * w,
        t,
        y(t),
        0,
        u + 0.08,
        y(u) - 0.085,
        s * w,
        t + 0.055,
        y(t) - 0.09,
        s * w,
      );
  }
  frond.setAttribute("position", new T.Float32BufferAttribute(leaves, 3));
  frond.setAttribute(
    "uv",
    new T.Float32BufferAttribute(new Float32Array((leaves.length / 3) * 2), 2),
  );
  frond.computeVertexNormals();

  const { add: b, finish } = batch();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const z = -i * 4.8,
        x = s * (8 + Math.sin(i * 5 + s) * 1.5),
        h = 1.5 + Math.sin(i * 3.7 + s) * 1.8;
      stone.add(i % 2 ? "#ffddbc" : "#ffeac6", x, h - 5, z, 4, 10, 4.7);
      if (i % 3 === 1) {
        for (const side of [-1, 1]) {
          b(
            "#b74626",
            x + side,
            h + 0.72,
            z,
            2.61,
            0.19,
            4.9,
            cube,
            -side * 0.46,
          );
          if (!compact)
            for (let j = -4; j <= 4; j++)
              b(
                "#da6334",
                x + side,
                h + 0.83,
                z + j * 0.55,
                0.095,
                2.57,
                0.095,
                tube,
                Math.PI / 2 - side * 0.46,
              );
        }
      }

      b("#c57550", x, h, z, 4.15, 0.3, 4.82);
      if (!compact)
        for (let a = -2; a <= 2; a++)
          b(sand, x - s * 1.8, h + 0.32, z + a * 0.94, 0.46, 0.43, 0.52);
      for (let a = -1; a <= 1; a++) {
        const X = x - s * 2,
          Z = z + a * 1.34;
        if (compact) {
          b(
            cream,
            X - s * 0.015,
            h - 1.12,
            Z,
            1,
            1.15,
            1,
            windowFace,
            0,
            (-s * Math.PI) / 2,
          );
          b(
            "#4a2730",
            X - s * 0.045,
            h - 1.12,
            Z,
            0.78,
            0.99,
            1,
            windowFace,
            0,
            (-s * Math.PI) / 2,
          );
          continue;
        }
        b("#4a2730", X, h - 1.18, Z, 0.05, 1, 0.78);
        b("#4a2730", X, h - 0.68, Z, 0.398, 0.41, 0.06, dome, 0, Math.PI / 2);
        b(cream, X, h - 0.68, Z, 1, 1, 1, arch, 0, Math.PI / 2);
        b("#cd8257", X, h - 1.72, Z, 0.35, 0.12, 1.01);
        for (const t of [-1, 1])
          b(cream, X, h - 1.17, Z + 0.44 * t, 0.18, 1, 0.12);
      }
      if (i % 2 === 0) {
        for (let a = 0; a < (compact ? 5 : 9); a++)
          b(
            a % 2 ? "#ffdc9b" : i % 4 ? "#b83722" : "#087274",
            x - s * 2.61,
            h - 0.47,
            z + (a - (compact ? 2 : 4)) * (compact ? 0.86 : 0.48),
            1.44,
            0.08,
            compact ? 0.86 : 0.48,
            cube,
            s * 0.35,
          );
      }
      stone.add("#edbd91", s * 14, h - 2, z, 6, 12, 4.8);
      if (!compact && i % 2)
        b("#e48150", s * 14, h + 4, z, 2.6, 2.3, 2.6, dome);
      if (i % 3 === 0) {
        const px = s * 5.6,
          H = 4.6 + i * 0.16;
        b("#915036", px, -1, z, 0.24, H * 2 + 2, 0.24, cone, s * 0.085);
        for (let a = 0; a < (compact ? 6 : 10); a++) {
          const r = a * 2.4,
            L = 1.35 + (a % 3) * 0.26;
          b(
            ["#236055", "#548243", "#829344"][a % 3],
            px - s * 0.46,
            H,
            z,
            L * 1.32,
            1.45,
            1.65,
            frond,
            0.28 - (a % 4) * 0.18,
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
  // A wide ceremonial gate spans the full road, above the jump envelope.
  const gateway = new T.TorusGeometry(
    4.1,
    0.38,
    compact ? 4 : 8,
    compact ? 12 : 24,
    Math.PI,
  );
  const molding = new T.TorusGeometry(4.1, 0.09, 5, 24, Math.PI);
  const gateZ = -36;
  b("#edb273", 0, 2.47, gateZ, 1, 1, 1, gateway);
  if (!compact) b("#ba6034", 0, 2.47, gateZ + 0.34, 1, 1, 1, molding);
  for (const sign of [-1, 1]) {
    stone.add("#fff3ce", sign * 4.24, 1.38, gateZ, 1, 3, 1.5);
    b(cream, sign * 4.24, 2.55, gateZ, 1.24, 0.39, 1.74);
    b("#984629", sign * 4.24, 2.29, gateZ, 1.16, 0.16, 1.65);
    if (!compact)
      for (let j = 0; j < 10; j++) {
        const theta = (sign * j * Math.PI) / 20;
        b(
          j % 2 ? "#f3ce94" : "#eaaa6e",
          4.15 * Math.sin(theta),
          2.47 + 4.15 * Math.cos(theta),
          gateZ,
          0.59,
          0.89,
          0.87,
          cube,
          -theta,
        );
      }
  }
  b("#bc6c37", 0, 6.62, gateZ, 0.81, 1.34, 1.03);
  b(jade, 0, 6.62, gateZ + 0.55, 0.52, 0.52, 0.05, cube, 0.785);
  b(gold, 0, 6.62, gateZ + 0.6, 0.31, 0.31, 0.04, cube, 0.785);
  const group = new T.Group(),
    detail = finish(),
    facades = stone.finish();
  detail.material = detail.material.clone();
  detail.material.side = T.DoubleSide;
  facades.receiveShadow =
    facades.castShadow =
    detail.castShadow =
    detail.receiveShadow =
      true;
  group.add(facades, detail);
  return group;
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
    // Keep the pillar taller than the jump apex and below the sightline.
    b("#b76044", 0, 1.07, 0, 1.08, 2.12, 0.96);
    for (const y of [0.17, 2.01]) b(cream, 0, y, 0, 1.31, 0.3, 1.1);
    for (const y of [0.37, 1.81]) b(dark, 0, y, 0, 1.17, 0.1, 1.02);
    b(dark, 0, 1.09, 0.49, 0.69, 0.69, 0.04, cube, 0.785);
    b(gold, 0, 1.09, 0.52, 0.43, 0.43, 0.04, cube, 0.785);
  } else {
    // Keep the opening and gold lower edge fixed for the slide animation.
    const arch = k === "arch";
    const postHeight = arch ? 1.84 : 1.81;
    for (const s of [-1, 1])
      b(
        arch ? sand : wood,
        s * 0.953,
        postHeight / 2,
        0,
        arch ? 0.19 : 0.09,
        postHeight,
        0.27,
      );
    b(arch ? sand : "#ac2330", 0, 1.49, 0, 1.98, 0.61, 0.34);
    b(gold, 0, 1.22, 0, 2, 0.085, 0.39);
    for (const s of [-1, 1])
      b(
        arch ? dark : "#fff2bb",
        s * 0.19,
        1.51,
        0.19,
        0.5,
        0.115,
        0.07,
        cube,
        s * 0.55,
      );
    if (arch) b(cream, 0, 1.85, 0, 2.1, 0.14, 0.42);
  }
  return finish();
}
export function coin(compact = false) {
  if (compact) {
    const { add, finish } = batch(
      new T.MeshBasicMaterial({ vertexColors: true }),
    );
    const rim = new T.CylinderGeometry(1, 1, 1, 8, 1, true);
    add("#ec8b15", 0, 0, 0, 0.29, 0.11, 0.29, rim, 0, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      add(
        "#ffda34",
        0,
        0,
        side * 0.055,
        0.29,
        0.29,
        1,
        new T.CircleGeometry(1, 8),
        0,
        side < 0 ? Math.PI : 0,
      );
      add(
        "#bd6316",
        0,
        0,
        side * 0.061,
        0.27,
        0.27,
        1,
        new T.PlaneGeometry(),
        Math.PI / 4,
        side < 0 ? Math.PI : 0,
      );
      add(
        "#fff8a1",
        0,
        0,
        side * 0.067,
        0.15,
        0.15,
        1,
        new T.PlaneGeometry(),
        Math.PI / 4,
        side < 0 ? Math.PI : 0,
      );
    }
    return finish();
  }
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
