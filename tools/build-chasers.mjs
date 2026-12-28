import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import fs from "node:fs";
globalThis.FileReader = class {
  async readAsArrayBuffer(b) {
    this.result = await b.arrayBuffer();
    this.onloadend();
  }
};
const tau = Math.PI * 2;
for (const name of ["Lions", "Chariot", "Wave", "Pharaoh"]) {
  const sea = name === "Wave",
    egypt = name === "Pharaoh",
    carriage = egypt || name === "Chariot";
  const bones = [],
    P = [],
    C = [],
    I = [],
    S = [],
    W = [];
  function joint(key, x, y, z, kind, phase = 0) {
    const bone = new T.Bone();
    bone.name = key;
    bone.position.set(x, y, z);
    if (bones.length) bones[0].add(bone);
    bones.push(bone);
    bone.kind = kind;
    bone.phase = phase;
    return bones.length - 1;
  }
  joint("Origin", 0, 0, 0, "root");
  function triangle(p, q, r, c, id) {
    const color = new T.Color(c);
    for (const v of [p, q, r]) {
      P.push(...v);
      C.push(color.r, color.g, color.b);
      S.push(id, 0, 0, 0);
      W.push(1, 0, 0, 0);
    }
  }
  // Cross sections perpendicular to the longitudinal, vertical or lateral axis.
  function loft(id, color, axis, rings, n = 10) {
    let last;
    for (const [x, y, z, a, b, tint] of rings) {
      const current = Array.from({ length: n }, (_, i) => {
        const r = (tau * (i + 0.5)) / n,
          u = Math.cos(r) * a,
          v = Math.sin(r) * b;
        return axis === "z"
          ? [x + u, y + v, z]
          : axis === "x"
            ? [x, y + u, z + v]
            : [x + v, y, z + u];
      });
      if (last)
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n;
          triangle(last[i], last[k], current[i], tint || color, id);
          triangle(current[i], last[k], current[k], tint || color, id);
        }
      last = current;
    }
  }
  const gold = "#ffb22e",
    wood = egypt ? "#e49e21" : "#812d1d";
  const dark = "#321523";
  if (!sea) {
    for (const sign of [-1, 1]) {
      const horse = egypt || (carriage && sign === 1),
        fur = horse ? "#ae4b27" : "#eba33c",
        mane = horse ? "#2c1a23" : "#9b3518";
      const x = sign * (carriage ? 0.62 : 0.83),
        z = carriage ? -0.68 : sign * 0.16;
      const head = joint("Head" + bones.length, x, 1.5, z - 0.42, "head", sign);
      loft(0, fur, "z", [
        [x, 1.31, z - 0.86, 0, 0],
        [x, 1.34, z - 0.6, 0.39, 0.51],
        [x, 1.3, z - 0.24, 0.445, 0.49],
        [x, 1.31, z + 0.3, 0.36, 0.39],
        [x, 1.34, z + 0.64, 0.421, 0.43],
        [x, 1.32, z + 0.95, 0, 0],
      ]);
      for (let f of [-1, 1])
        for (let l of [-1, 1]) {
          const a = x + l * 0.245,
            b = z + f * 0.45;
          const leg = joint(
            "Leg" + bones.length,
            a,
            1.28,
            b,
            "leg",
            Math.PI * (f * l > 0 ? 1 : 0) + 0.45 * f + sign,
          );
          loft(
            leg,
            fur,
            "y",
            [
              [a, 0.035, b - 0.06, 0.01, 0.01],
              [a, 0.06, b - 0.06, 0.19, 0.13, horse ? dark : "#ffcf74"],
              [a, 0.19, b, 0.134, 0.12, horse ? dark : "#ffcf74"],
              [a, 0.42, b, 0.096, 0.085],
              [a, 0.7, b - f * 0.12, 0.14, 0.122],
              [a, 1.09, b, 0.218, 0.19],
              [a, 1.46, b, 0.17, 0.15],
              [a, 1.5, b, 0, 0],
            ],
            8,
          );
        }
      if (horse) {
        loft(head, fur, "y", [
          [x, 1.25, z - 0.33, 0.45, 0.34],
          [x, 1.74, z - 0.6, 0.37, 0.294],
          [x, 2.18, z - 0.74, 0.28, 0.21],
          [x, 2.32, z - 0.84, 0.01, 0.01],
        ]);
        loft(head, mane, "y", [
          [x, 1.52, z - 0.08, 0.22, 0.17],
          [x, 1.99, z - 0.29, 0.23, 0.155],
          [x, 2.32, z - 0.62, 0.26, 0.145],
          [x, 2.46, z - 0.77, 0.1, 0.055],
        ]);
        loft(head, fur, "z", [
          [x, 1.87, z - 1.43, 0, 0],
          [x, 1.89, z - 1.41, 0.163, 0.17, dark],
          [x, 1.94, z - 1.3, 0.19, 0.21, dark],
          [x, 2, z - 1.24, 0.21, 0.22, gold],
          [x, 2.2, z - 0.96, 0.25, 0.251],
          [x, 2.22, z - 0.7, 0.241, 0.22],
          [x, 2.16, z - 0.54, 0, 0],
        ]);
        loft(0, wood, "z", [
          [x, 1.3, z - 0.24, 0.47, 0.51],
          [x, 1.3, z - 0.17, 0.47, 0.51, gold],
          [x, 1.3, z + 0.13, 0.428, 0.457],
          [x, 1.3, z + 0.18, 0.42, 0.45, gold],
        ]);
      } else {
        loft(
          head,
          mane,
          "z",
          [
            [x, 1.75, z - 1.27, 0, 0],
            [x, 1.72, z - 1.14, 0.56, 0.57],
            [x, 1.67, z - 0.73, 0.71, 0.78],
            [x, 1.63, z - 0.4, 0.63, 0.71],
            [x, 1.61, z - 0.14, 0.41, 0.46],
            [x, 1.55, z - 0.04, 0, 0],
          ],
          14,
        );
        for (let l = 0; l < 15; l++) {
          const r = (l * tau) / 15,
            dx = Math.cos(r),
            dy = Math.sin(r);
          loft(
            head,
            l % 2 ? "#bc451a" : "#803115",
            "z",
            [
              [x + 0.49 * dx, 1.71 + 0.55 * dy, z - 1.03, 0, 0],
              [x + 0.551 * dx, 1.68 + 0.62 * dy, z - 0.67, 0.18, 0.207],
              [x + 0.45 * dx, 1.66 + 0.52 * dy, z - 0.16, 0.15, 0.14],
              [x + 0.49 * dx, 1.58 + 0.53 * dy, z + 0.06, 0, 0],
            ],
            6,
          );
        }
        loft(head, fur, "z", [
          [x, 1.61, z - 1.65, 0.12, 0.09],
          [x, 1.61, z - 1.55, 0.21, 0.18, dark],
          [x, 1.72, z - 1.38, 0.38, 0.32],
          [x, 1.74, z - 1.15, 0.48, 0.48],
          [x, 1.72, z - 0.95, 0, 0],
        ]);
      }
      for (const s of [-1, 1]) {
        const a = x + s * (horse ? 0.16 : 0.375),
          h = horse ? 2.27 : 2.14;
        loft(
          head,
          horse ? fur : "#ffb944",
          "y",
          [
            [a, h, z - 0.81, 0.12, 0.13],
            [a + s * 0.03, h + 0.18, z - 0.8, 0.11, 0.12],
            [a + s * 0.08, h + (horse ? 0.39 : 0.285), z - 0.78, 0.015, 0.012],
          ],
          7,
        );
      }
    }
    if (carriage) {
      for (const s of [-1, 1]) {
        const x = s * 1.09;
        loft(0, wood, "z", [
          [x, 1.01, -1.24, 0.06, 0.06],
          [x, 1.01, 1.47, 0.07, 0.07],
        ]);
        const wheel = joint("Wheel" + bones.length, x, 0.68, 1.12, "wheel");
        loft(
          wheel,
          wood,
          "x",
          [
            [x - 0.12, 0.68, 1.12, 0, 0],
            [x - 0.1, 0.68, 1.12, 0.65, 0.65],
            [x + 0.1, 0.68, 1.12, 0.65, 0.65, gold],
            [x + 0.12, 0.68, 1.12, 0, 0],
          ],
          18,
        );
        for (let i = 0; i < 10; i++) {
          const a = (i * tau) / 10,
            h = x + 0.13 * s;
          triangle(
            [h, 0.68, 1.12],
            [h, 0.68 + 0.6 * Math.cos(a), 1.12 + 0.6 * Math.sin(a)],
            [
              h,
              0.68 + 0.6 * Math.cos(a + 0.17),
              1.12 + 0.6 * Math.sin(a + 0.17),
            ],
            gold,
            wheel,
          );
        }
      }
      loft(
        0,
        egypt ? "#ffc94b" : "#b63221",
        "y",
        [
          [0, 0.63, 1.08, 0.63, 1],
          [0, 0.78, 1.08, 0.64, 1, gold],
          [0, 1.48, 1.08, 0.7, 1.05],
          [0, 1.6, 1.08, 0.71, 1.08, gold],
        ],
        8,
      );
      if (egypt) {
        for (const s of [-1, 1]) {
          const x = 0.32 * s;
          loft(0, "#104970", "y", [
            [x, 1.43, 1, 0.22, 0.22],
            [x, 2.07, 1, 0.25, 0.28],
            [x, 2.23, 1, 0.17, 0.13, gold],
          ]);
          loft(0, "#934222", "y", [
            [x, 2.2, 1, 0.145, 0.14],
            [x, 2.46, 1, 0.195, 0.185],
            [x, 2.58, 1, 0.134, 0.14],
          ]);
          loft(0, gold, "y", [
            [x, 2.43, 1, 0.23, 0.22],
            [x, 2.55, 1, 0.24, 0.23],
            [x, 2.72, 1, 0.163, 0.159, "#135389"],
            [x, 2.84, 1, 0, 0, gold],
          ]);
          loft(0, wood, "y", [
            [s * 0.715, 1.03, 1, 0.035, 0.035],
            [s * 0.715, 3.1, 0.93, 0.034, 0.034],
            [s * 0.715, 3.21, 0.92, 0.096, 0.095],
            [s * 0.715, 3.5, 0.91, 0, 0, "#fff0ac"],
          ]);
        }
      } else {
        for (const s of [-1, 1])
          loft(0, wood, "y", [
            [s * 0.86, 1.5, 1, 0.04, 0.04],
            [s * 0.86, 2.84, 1, 0.04, 0.04],
            [s * 0.86, 2.98, 1, 0, 0, gold],
          ]);
        loft(
          0,
          "#ae281d",
          "y",
          [
            [0, 2.32, 1, 0.58, 1.15],
            [0, 2.4, 1, 0.62, 1.18, gold],
            [0, 2.69, 1, 0.32, 0.72],
            [0, 2.84, 1, 0.015, 0.015, gold],
          ],
          8,
        );
      }
    }
  } else {
    // A ridged sea serpent breaching the curling wave.
    const crest = joint("Leviathan", 0, 2, 0, "wave");
    loft(crest, "#106579", "y", [
      [0, 1, 0, 0.45, 0.39],
      [0, 2.46, 0.08, 0.58, 0.45],
      [0, 2.93, -0.17, 0.42, 0.47],
      [0, 3.06, -0.22, 0.068, 0.11],
    ]);
    loft(crest, "#117a87", "z", [
      [0, 2.62, -1.21, 0.19, 0.18],
      [0, 2.67, -0.86, 0.31, 0.21],
      [0, 2.76, -0.33, 0.52, 0.32],
      [0, 2.8, 0.11, 0.15, 0.18],
    ]);
    for (const s of [-1, 1]) {
      loft(crest, "#fcba4b", "y", [
        [s * 0.34, 2.86, -0.16, 0.13, 0.16],
        [s * 0.46, 3.13, 0, 0.111, 0.12],
        [s * 0.59, 3.32, 0.19, 0, 0],
      ]);
      loft(crest, "#ffe275", "y", [
        [s * 0.39, 2.74, -0.61, 0.084, 0.086],
        [s * 0.39, 2.86, -0.61, 0.086, 0.09],
      ]);
    }
    for (let j = 0; j < 24; j++) {
      const x = (j - 12) * 0.245,
        h = 2.28 + 0.21 * Math.cos(x * 3) + 0.13 * Math.sin(x * 7);
      const id = joint("Crest" + j, x, 1, 0, "wave", x * 3.3);
      loft(
        id,
        "#035682",
        "y",
        [
          [x, 0, 0, 0.75, 0.39],
          [x, 0.91, 0.14, 0.62, 0.36, "#046997"],
          [x, h - 0.53, 0.15, 0.47, 0.327, "#058dba"],
          [x, h - 0.23, -0.08, 0.49, 0.32, "#2ccee0"],
          [x, h, -0.48, 0.44, 0.34, "#a3ecf2"],
          [x, h + 0.125, -0.67, 0.19, 0.19, "#f5ffff"],
          [x, h + 0.14, -0.68, 0, 0, "#fffaf2"],
        ],
        8,
      );
      for (let k = 1; k <= 2; k++) {
        const y = h + 0.25 + 0.16 * Math.sin(j * k) + k * 0.08;
        loft(
          id,
          "#ebffff",
          "y",
          [
            [x, y - 0.11, -k * 0.54, 0, 0],
            [x, y, -k * 0.54, 0.068, 0.06],
            [x, y + 0.064, -k * 0.54, 0, 0],
          ],
          5,
        );
      }
    }
  }
  const geo = new T.BufferGeometry();
  for (const [key, data, n] of [
    ["position", P, 3],
    ["color", C, 3],
    ["skinWeight", W, 4],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, n));
  geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(S, 4));
  geo.computeVertexNormals();
  const mesh = new T.SkinnedMesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  mesh.add(bones[0]);
  mesh.bind(new T.Skeleton(bones));
  const clips = ["idle", "run", "jump", "slide", "stumble", "caught"].map(
    (key) => {
      const tracks = [],
        seconds = key === "idle" ? 2 : 0.84,
        amp = key === "idle" ? 0.15 : key === "caught" ? 1.5 : 1;
      for (const b of bones) {
        const times = [],
          rot = [],
          xyz = [];
        for (let i = 0; i <= 16; i++) {
          const t = i / 16,
            r = t * tau + b.phase,
            c = Math.sin(r) * amp;
          times.push(t * seconds);
          const q = new T.Quaternion().setFromEuler(
            new T.Euler(
              b.kind === "wheel"
                ? -t * tau * 2
                : b.kind === "leg"
                  ? c * 0.61
                  : b.kind === "head"
                    ? 0.145 * c
                    : b.kind === "wave"
                      ? 0.13 * c
                      : 0,
              0,
              0,
            ),
          );
          rot.push(...q.toArray());
          xyz.push(
            b.position.x,
            b.position.y +
              (b.kind === "wave"
                ? 0.15 * c
                : b.kind === "root"
                  ? Math.sin(r * 2) * amp * 0.068
                  : 0),
            b.position.z,
          );
        }
        tracks.push(
          new T.QuaternionKeyframeTrack(b.name + ".quaternion", times, rot),
          new T.VectorKeyframeTrack(b.name + ".position", times, xyz),
        );
      }
      return new T.AnimationClip(key, seconds, tracks);
    },
  );
  const data = await new GLTFExporter().parseAsync(mesh, {
    binary: true,
    animations: clips,
  });
  fs.writeFileSync("public/art/" + name + ".glb", Buffer.from(data));
}
