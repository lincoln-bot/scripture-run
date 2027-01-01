import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import fs from "node:fs";
globalThis.FileReader = class {
  async readAsArrayBuffer(b) {
    this.result = await b.arrayBuffer();
    this.onloadend();
  }
};
const { sin, cos, PI } = Math,
  tau = 2 * PI;
const compact = process.argv.includes("--compact");
const folder = compact ? "public/models/compact/" : "public/models/";
fs.mkdirSync(folder, { recursive: true });
for (const name of [
  "David",
  "Samson",
  "Daniel",
  "Jonah",
  "Goliath",
  "Moses",
  "Elijah",
  "Esther",
  "Paul",
  "Joshua",
  "Deborah",
  "Peter",
  "Gideon",
  "Solomon",
  "Ruth",
  "Joseph",
  "Nehemiah",
  "Rebel",
  "Harvester",
  "Potiphar",
  "Raider",
  "Royal",
  "Palace",
  "Centurion",
]) {
  const palette = {
    Solomon: ["#452774", "#c74629", "#26171a"],
    Ruth: ["#eeae4c", "#247867", "#713621"],
    Joseph: ["#fdce56", "#c42d46", "#271623"],
    Nehemiah: ["#375a89", "#852c1a", "#272935"],
    Rebel: ["#b6213f", "#631134", "#e3ae40"],
    Harvester: ["#799039", "#385d30", "#ce8542"],
    Potiphar: ["#faf2cf", "#089494", "#ecb62c"],
    Raider: ["#513e77", "#363251", "#788797"],
  }[name];
  if (process.argv.includes("--prestige") && !palette) continue;
  const solomon = name === "Solomon",
    ruth = name === "Ruth",
    joseph = name === "Joseph",
    nehemiah = name === "Nehemiah";
  const joshua = nehemiah || name === "Joshua",
    deborah = name === "Deborah",
    peter = name === "Peter",
    gideon = name === "Gideon";
  if (
    process.argv.includes("--quests") &&
    !(joshua || deborah || peter || gideon)
  )
    continue;
  const moses = name === "Moses",
    esther = name === "Esther" || deborah || ruth,
    elijah = name === "Elijah",
    paul = joseph || name === "Paul",
    royal = name === "Harvester" || name === "Raider" || name === "Royal",
    palace = name === "Rebel" || name === "Potiphar" || name === "Palace",
    roman = name === "Centurion",
    guard = royal || palace || roman;
  if (guard && !compact) continue;
  const boy = name === "David",
    strong = name === "Samson",
    court = solomon || name === "Daniel" || moses || esther || paul,
    giant = name === "Goliath" || guard,
    sea = name === "Jonah" || peter;
  const skin = strong
      ? "#ae6035"
      : court
        ? "#da935e"
        : giant
          ? "#934325"
          : "#c87842",
    hair = palette
      ? palette[2]
      : peter
        ? "#a2a0a0"
        : deborah
          ? "#492316"
          : gideon
            ? "#a3441b"
            : moses
              ? "#e6dfd2"
              : paul
                ? "#554742"
                : elijah
                  ? "#552217"
                  : esther
                    ? "#261523"
                    : court
                      ? "#80533a"
                      : strong
                        ? "#381e18"
                        : "#41251d",
    cloth = palette
      ? palette[0]
      : joshua
        ? "#126250"
        : deborah
          ? "#fff0ae"
          : gideon
            ? "#a1261c"
            : peter
              ? "#135699"
              : moses
                ? "#eddec4"
                : esther
                  ? "#d34474"
                  : elijah
                    ? "#ac3911"
                    : paul
                      ? "#efe5c2"
                      : roman
                        ? "#b21a19"
                        : palace
                          ? "#6b268c"
                          : royal
                            ? "#883525"
                            : boy
                              ? "#308977"
                              : court
                                ? "#b98956"
                                : strong
                                  ? "#92505a"
                                  : sea
                                    ? "#1f787b"
                                    : "#294160",
    trim = boy ? "#9acb94" : strong ? "#d19975" : "#f7be60",
    coat = palette
      ? palette[1]
      : deborah
        ? "#047b7e"
        : moses
          ? "#9b3124"
          : esther
            ? "#712080"
            : paul
              ? "#174b80"
              : "#405888",
    leather = "#65331d",
    gold = "#edaa43",
    ink = "#28151b",
    band = peter
      ? "#ec9d36"
      : boy
        ? "#254e9b"
        : sea
          ? "#f3d297"
          : giant
            ? gold
            : cloth;
  const bulk = strong || giant ? 1.26 : 1;
  const bones = [],
    P = [],
    C = [],
    I = [],
    W = [],
    F = [];
  function joint(name, parent, x, y, z = 0) {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent?.add(b);
    bones.push(b);
    return b;
  }
  const hips = joint("Hips", null, 0, 0.96),
    spine = joint("Spine", hips, 0, 0.04),
    head = joint("Head", spine, 0, 0.52),
    locks = joint("Locks", head, 0, 0.13, 0.09);
  // Cross-sections in bind space. Profile entries specify height, half-width,
  // front/back radius, displacements and optional secondary skin influence.
  function skinPart(b, col, x, z, rows, n = 14, fold = 0) {
    if (compact) n = n >= 14 ? 8 : n >= 10 ? 6 : 4;
    const start = P.length / 3;
    for (let j = 0; j < rows.length; j++) {
      const [y, w, h, dx = 0, dz = 0, b2 = b, mix = 0] = rows[j];
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n,
          k = 1 + fold * cos(6 * a),
          c = new T.Color(typeof col === "function" ? col(a, j) : col);
        P.push(x + dx + w * cos(a) * k, y, z + dz + h * sin(a) * k);
        C.push(c.r, c.g, c.b);
        I.push(bones.indexOf(b), bones.indexOf(b2), 0, 0);
        W.push(1 - mix, mix, 0, 0);
        const u = start + j * n + i,
          v = start + j * n + ((i + 1) % n);
        if (j) F.push(u - n, u, v, v, v - n, u - n);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      const t = start + (rows.length - 1) * n;
      F.push(start, start + i, start + i + 1, t, t + i + 1, t + i);
    }
  }
  function stripe(b, c, x, z, y, w, d, h, n = 14) {
    skinPart(
      b,
      c,
      x,
      z,
      [
        [y, w, d],
        [y + h, w, d],
      ],
      n,
    );
  }
  function strand(b, c, points, n = 7) {
    skinPart(
      b,
      c,
      0,
      0,
      points.map(([x, y, z, r, d = r]) => [y, r, d, x, z]),
      n,
    );
  }
  const vest = palette
    ? palette[1]
    : palace
      ? "#842ba8"
      : royal
        ? "#984629"
        : roman
          ? "#606473"
          : strong
            ? skin
            : giant
              ? "#a06132"
              : cloth;
  skinPart(
    spine,
    vest,
    0,
    0,
    [
      [0.925, 0.16, 0.12, 0, 0, hips, 1],
      [1, 0.15, 0.113, 0, 0, hips, 0.55],
      [1.09, 0.147, 0.108],
      [1.16, 0.16 * bulk, 0.118],
      [1.29, 0.199 * bulk, 0.145, 0, -0.013],
      [1.37, 0.211 * bulk, 0.14],
      [1.42, 0.193 * bulk, 0.106],
      [1.48, 0.079, 0.077],
    ],
    24,
    strong ? 0 : 0.025,
  );
  skinPart(spine, skin, 0, 0, [
    [1.42, 0.084, 0.079],
    [1.51, 0.07, 0.068],
    [1.59, 0.09, 0.084, 0, 0, head, 1],
  ]);
  if (!strong) {
    skinPart(
      spine,
      trim,
      0,
      0,
      [
        [1.43, 0.169 * bulk, 0.112],
        [1.445, 0.153 * bulk, 0.103],
        [1.485, 0.085, 0.08],
      ],
      20,
    );
    // diagonal baldric across back and front
    if (!court)
      for (const s of [-1, 1])
        strand(spine, sea ? trim : leather, [
          [0.125, 0.99, s * 0.082, 0.031, 0.016],
          [0.066, 1.113, s * 0.107, 0.033, 0.018],
          [-0.039, 1.253, s * 0.145 - 0.012, 0.035, 0.02],
          [-0.145, 1.382, s * 0.119, 0.034, 0.022],
          [-0.175, 1.439, s * 0.055, 0.029, 0.065],
        ]);
  }
  skinPart(
    hips,
    cloth,
    0,
    0,
    [
      [0.825, 0.204 * bulk, 0.156],
      [0.889, 0.198 * bulk, 0.148],
      [0.995, 0.156 * bulk, 0.122],
      [1.04, 0.159, 0.12],
    ],
    24,
    0.045,
  );
  stripe(
    hips,
    court ? "#963423" : leather,
    0,
    0,
    0.981,
    0.172 * bulk,
    0.136,
    0.071,
    24,
  );
  stripe(hips, gold, 0, 0, 1.034, 0.175 * bulk, 0.139, 0.009, 24);
  stripe(hips, gold, 0, -0.137, 0.986, 0.046, 0.016, 0.052, 8);
  if (strong) {
    for (const side of [-1, 1])
      strand(
        spine,
        skin,
        [
          [side * 0.106, 1.226, -0.118, 0.044, 0.018],
          [side * 0.108, 1.258, -0.122, 0.098, 0.042],
          [side * 0.108, 1.324, -0.11, 0.11, 0.054],
          [side * 0.1, 1.399, -0.083, 0.086, 0.033],
          [side * 0.09, 1.427, -0.075, 0.043, 0.016],
        ],
        14,
      );
  }
  if (court)
    skinPart(
      spine,
      (a) => (sin(a) < -0.7 ? cloth : coat),
      0,
      0,
      [
        [0.86, 0.235, 0.169, 0, 0, hips, 1],
        [1, 0.196, 0.147, 0, 0, hips, 0.8],
        [1.29, 0.219, 0.176],
        [1.413, 0.215, 0.137],
        [1.49, 0.104, 0.094],
      ],
      24,
      0.04,
    );
  for (const s of [-1, 1]) {
    const x = s * 0.105,
      ax = s * 0.224 * bulk,
      tag = s < 0 ? "L" : "R";
    const thigh = joint("Thigh" + tag, hips, x, 0),
      shin = joint("Shin" + tag, thigh, 0, -0.43),
      foot = joint("Foot" + tag, shin, 0, -0.43);
    const arm = joint("Arm" + tag, spine, ax, 0.365),
      fore = joint("Fore" + tag, arm, 0, -0.295),
      hand = joint("Hand" + tag, fore, 0, -0.27);
    const leg = court || sea ? cloth : skin;
    skinPart(shin, leg, x, 0, [
      [0.077, 0.046, 0.053, 0, 0, foot, 0.7],
      [0.175, 0.04, 0.042],
      [0.268, 0.057, 0.057, 0, 0.012],
      [0.361, 0.071, 0.073, 0, 0.017],
      [0.454, 0.062, 0.067],
      [0.508, 0.066, 0.065, 0, -0.01, thigh, 0.28],
      [0.545, 0.073, 0.074, 0, -0.01, thigh, 0.65],
      [0.614, 0.082, 0.095, 0, -0.006, thigh, 1],
      [0.765, 0.097, 0.107, 0, 0, thigh, 1],
      [0.906, 0.094, 0.112, 0, 0, thigh, 1],
    ]);
    skinPart(
      thigh,
      (a, j) => (j === 0 ? trim : court && cos(a) * s > -0.35 ? coat : cloth),
      x,
      0,
      [
        [court ? 0.481 : strong ? 0.6 : 0.652, 0.096, 0.119],
        [court ? 0.509 : strong ? 0.632 : 0.678, 0.102, 0.124],
        [0.806, 0.106, 0.134],
        [0.9, 0.112, 0.143, 0, 0, hips, 0.24],
        [0.98, 0.091, 0.115, 0, 0, hips, 0.93],
      ],
      18,
      0.04,
    );
    // Split coat and wrap panels follow each thigh independently.
    if (court || strong) {
      const edge = court ? 0.483 : 0.545 + s * 0.041;
      skinPart(
        thigh,
        (a, j) =>
          j === 0 ? trim : court ? (sin(a) < -0.66 ? cloth : coat) : cloth,
        x,
        0,
        [
          [edge, 0.13, 0.143, -s * 0.01, 0.006],
          [edge + 0.018, 0.133, 0.146, -s * 0.01, 0.006],
          [0.771, 0.123, 0.152, -s * 0.008, 0, hips, 0.08],
          [0.886, 0.117, 0.151, -s * 0.007, 0, hips, 0.36],
          [0.99, 0.089, 0.12, -s * 0.021, 0, hips, 0.96],
        ],
        20,
        0.055,
      );
    }
    // layered soles, instep, heel and leather bindings
    skinPart(
      foot,
      leather,
      x,
      0,
      [
        [0.005, 0.067, 0.147, 0, -0.065],
        [0.032, 0.074, 0.15, 0, -0.065],
        [0.049, 0.069, 0.144, 0, -0.067],
      ],
      14,
    );
    skinPart(
      foot,
      skin,
      x,
      0,
      [
        [0.04, 0.067, 0.14, 0, -0.065],
        [0.071, 0.067, 0.139, 0, -0.066],
        [0.095, 0.055, 0.09, 0, -0.021],
        [0.14, 0.044, 0.053],
      ],
      14,
    );
    stripe(foot, leather, x, -0.135, 0.063, 0.071, 0.031, 0.029);
    for (const [y, w] of [
      [0.125, 0.055],
      [0.19, 0.052],
      [0.285, 0.068],
      [0.36, 0.079],
    ])
      stripe(shin, leather, x, 0.009, y, w, w + 0.004, 0.032);
    stripe(shin, gold, x, 0.014, 0.385, 0.077, 0.08, 0.008);
    skinPart(fore, skin, ax, 0, [
      [0.758, 0.037, 0.04, 0, 0, hand, 0.8],
      [0.844, 0.039, 0.041],
      [0.969, 0.059 * bulk, 0.058 * bulk],
      [1.045, 0.052, 0.052, 0, 0, arm, 0.22],
      [1.082, 0.059, 0.06, 0, 0, arm, 0.65],
      [1.17, 0.07 * bulk, 0.078 * bulk, 0, -0.009, arm, 1],
      [1.234, 0.066 * bulk, 0.073 * bulk, 0, 0, arm, 1],
      [1.329, 0.082 * bulk, 0.091 * bulk, 0, 0, arm, 1],
      [1.393, 0.069 * bulk, 0.078 * bulk, 0, 0, arm, 1],
      [1.431, 0.025, 0.036, -s * 0.026, 0, arm, 1],
    ]);
    if (!strong) {
      skinPart(
        arm,
        (a, j) => (j === 0 ? trim : court ? coat : vest),
        ax,
        0,
        [
          [1.162, 0.085 * bulk, 0.088 * bulk],
          [1.19, 0.087 * bulk, 0.091 * bulk],
          [1.33, 0.096 * bulk, 0.107 * bulk],
          [1.409, 0.081 * bulk, 0.091 * bulk, -s * 0.022],
          [1.451, 0.038, 0.053, -s * 0.063],
        ],
        16,
        0.035,
      );
      if (court)
        skinPart(fore, coat, ax, 0, [
          [0.833, 0.083, 0.088],
          [1.012, 0.08, 0.083],
          [1.077, 0.076, 0.078, 0, 0, arm, 0.6],
          [1.212, 0.074, 0.08, 0, 0, arm, 1],
        ]);
    }
    stripe(fore, leather, ax, 0, 0.821, 0.053, 0.054, 0.068);
    stripe(fore, gold, ax, 0, 0.87, 0.056, 0.057, 0.011);
    skinPart(hand, skin, ax, 0, [
      [0.657, 0.028, 0.036],
      [0.687, 0.052, 0.064],
      [0.748, 0.05, 0.068],
      [0.795, 0.039, 0.045],
      [0.822, 0.036, 0.041],
    ]);
    strand(hand, skin, [
      [ax - s * 0.035, 0.694, -0.042, 0.021],
      [ax - s * 0.038, 0.738, -0.051, 0.026],
      [ax - s * 0.022, 0.779, -0.028, 0.016],
    ]);
    // temples, ears, eyes with lids, brows
    strand(head, skin, [
      [s * 0.152, 1.57, 0.005, 0.016],
      [s * 0.17, 1.611, 0, 0.037, 0.027],
      [s * 0.171, 1.658, 0, 0.031, 0.026],
      [s * 0.16, 1.672, 0, 0.01],
    ]);
    const ex = s * 0.069;
    stripe(head, "#fff1d7", ex, -0.15, 1.611, 0.041, 0.02, 0.046);
    stripe(head, ink, ex, -0.17, 1.614, 0.021, 0.011, 0.042);
    stripe(head, "#ffffff", ex - 0.006, -0.18, 1.639, 0.007, 0.005, 0.012, 7);
    strand(head, hair, [
      [ex - s * 0.009, 1.668, -0.16, 0.034, 0.009],
      [ex, 1.682, -0.161, 0.047, 0.01],
      [ex + s * 0.009, 1.69, -0.16, 0.032, 0.009],
    ]);
  }
  skinPart(
    head,
    skin,
    0,
    0,
    [
      [1.495, 0.052, 0.066, 0, -0.052],
      [1.526, 0.111, 0.115, 0, -0.039],
      [1.587, 0.156, 0.151, 0, -0.016],
      [1.646, 0.175, 0.165],
      [1.724, 0.173, 0.158],
      [1.793, 0.128, 0.128],
      [1.823, 0.062, 0.07],
    ],
    24,
  );
  strand(head, skin, [
    [0, 1.574, -0.167, 0.016],
    [0, 1.593, -0.179, 0.028, 0.024],
    [0, 1.639, -0.16, 0.013],
  ]);
  stripe(head, "#833831", 0, -0.161, 1.551, 0.042, 0.007, 0.009);
  if (!boy && !esther) {
    skinPart(
      head,
      hair,
      0,
      -0.02,
      [
        [
          moses ? 1.24 : elijah ? 1.315 : court ? 1.474 : 1.405,
          0.043,
          0.055,
          0,
          -0.098,
        ],
        [1.508, 0.122, 0.131, 0, -0.039],
        [1.55, 0.151, 0.151, 0, -0.012],
        [1.581, 0.157, 0.148],
      ],
      20,
      0.045,
    );
    stripe(head, hair, 0, -0.162, 1.56, 0.085, 0.016, 0.019);
  }
  skinPart(
    head,
    hair,
    0,
    0.017,
    [
      [1.678, 0.181, 0.163],
      [1.743, 0.194, 0.184],
      [1.824, 0.162, 0.155],
      [1.87, 0.09, 0.088],
      [1.888, 0.022, 0.021],
    ],
    20,
    0.055,
  );
  for (let i = 0; i < 17; i++) {
    const a = (i * tau) / 17,
      x = cos(a),
      z = sin(a),
      back = z > -0.43,
      r = 0.047 + 0.011 * sin(i * 7);
    const long = (strong || esther || elijah) && back,
      end = long
        ? 1.08 + 0.14 * sin(4 * i)
        : back
          ? 1.552 + 0.042 * sin(7 * i)
          : 1.717 + 0.021 * sin(4 * i);
    const col =
      moses || paul || esther
        ? hair
        : i % 3
          ? hair
          : strong
            ? "#542e1f"
            : "#633b26";
    const pts = [
      [x * 0.186, end, back ? 0.058 + z * 0.15 : z * 0.17, 0.009],
      [
        x * 0.186 + 0.018,
        end + 0.05,
        back ? 0.064 + z * 0.155 : z * 0.17,
        r * 0.85,
      ],
    ];
    if (long)
      pts.push(
        [x * 0.205 - 0.025, 1.41, 0.104 + z * 0.148, r * 0.86],
        [x * 0.177, 1.57, 0.06 + z * 0.15, r],
      );
    pts.push(
      [x * 0.164, 1.748, 0.014 + z * 0.161, r],
      [x * 0.127 - 0.024, 1.831, 0.014 + z * 0.126, r],
      [x * 0.057 - 0.072, 1.89 + 0.027 * sin(i * 4), z * 0.069, 0.007],
    );
    strand(long ? locks : head, col, pts, 8);
  }
  if (boy || sea || giant) {
    stripe(head, band, 0, 0.012, 1.695, 0.222, 0.216, 0.061, 28);
    stripe(
      head,
      giant ? "#8f3c19" : "#92b7ce",
      0,
      0.012,
      1.706,
      0.223,
      0.217,
      0.008,
      28,
    );
    if (giant)
      strand(head, palace ? "#ac52e1" : royal ? "#ffa524" : "#b52922", [
        [0, 1.74, 0, 0.05, 0.21],
        [0, 1.98, 0.035, 0.042, 0.198],
        [0, 2.061, 0.094, 0.018, 0.126],
      ]);
    else
      for (const s of [-1, 1])
        strand(locks, band, [
          [s * 0.142, 1.452 + s * 0.048, 0.27, 0.019],
          [s * 0.092, 1.55, 0.252, 0.041, 0.014],
          [s * 0.013, 1.721, 0.216, 0.035, 0.027],
        ]);
  }

  if (joshua || gideon || deborah || peter) {
    const accent = joshua
      ? "#e6ad50"
      : deborah
        ? "#129898"
        : peter
          ? "#eac798"
          : "#ffc447";
    stripe(spine, accent, 0, 0, 1.014, 0.235, 0.171, 0.072, 16);
    for (const side of [-1, 1]) {
      strand(spine, accent, [
        [side * 0.13, 1, 0.14, 0.025],
        [side * 0.14, 1.28, 0.16, 0.032],
        [side * 0.18, 1.42, 0.108, 0.046],
        [side * 0.09, 1.46, 0.065, 0.038],
      ]);
    }
    if (joshua || gideon || deborah) {
      stripe(head, accent, 0, 0.012, 1.705, 0.226, 0.225, 0.079, 24);
      stripe(head, gold, 0, 0.012, 1.738, 0.227, 0.226, 0.014, 24);
      stripe(head, gold, 0, -0.22, 1.688, 0.035, 0.017, 0.069, 8);
    }
    if (joshua) {
      for (let i = 0; i < 4; i++)
        stripe(
          spine,
          i % 2 ? gold : "#76442b",
          0,
          0,
          1.112 + i * 0.075,
          0.244 + i * 0.015,
          0.17,
          0.068,
          14,
        );
    }
    if (gideon) {
      strand(spine, leather, [
        [-0.15, 0.99, 0.17, 0.023],
        [0.22, 1.55, 0.21, 0.027],
      ]);
      strand(spine, "#ff942e", [
        [0.22, 1.55, 0.21, 0.053],
        [0.24, 1.67, 0.23, 0.071],
        [0.28, 1.79, 0.2, 0.004],
      ]);
    }
    if (deborah) {
      for (const side of [-1, 1])
        strand(locks, "#15ab9f", [
          [side * 0.13, 1.29, 0.18, 0.04],
          [side * 0.18, 1.57, 0.18, 0.07],
          [0, 1.84, 0.1, 0.06],
        ]);
    }
  }
  if (joseph || solomon) {
    const colors = joseph
      ? [
          "#f0811f",
          "#0caea9",
          "#fecc45",
          "#3a4792",
          "#e83942",
          "#ffc047",
          "#02998d",
        ]
      : [
          "#ffc344",
          "#be382c",
          "#913279",
          "#efc144",
          "#913279",
          "#be382c",
          "#ffc344",
        ];
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.056;
      strand(spine, colors[i + 3], [
        [x, 1.448, 0.095, 0.035],
        [x, 1.33, 0.186, 0.039],
        [x, 1.05, 0.203, 0.042],
        [x * 1.19, 1.0, 0.18, 0.042],
        [x * 1.26, 0.957 + 0.008 * Math.abs(i), 0.166, 0.038],
      ]);
    }
  }
  if (ruth || nehemiah) {
    stripe(
      head,
      ruth ? "#269886" : "#b14226",
      0,
      0.012,
      1.7,
      0.238,
      0.238,
      0.085,
      24,
    );
    for (let i = -2; i <= 2; i++)
      strand(head, gold, [
        [0.19, 1.66, 0.149, 0.012],
        [0.2 + i * 0.024, 1.75, 0.165, 0.018],
        [0.21 + i * 0.032, 1.79 - 0.012 * Math.abs(i), 0.16, 0.002],
      ]);
  }
  if ((esther && !deborah && !ruth) || solomon) {
    // Circlet with pointed gold leaves and inset turquoise stones.
    stripe(head, gold, 0, 0.012, 1.702, 0.228, 0.226, 0.058, 24);
    const leaves = compact && solomon ? 7 : 10;
    for (let i = 0; i < leaves; i++) {
      const a = (i * tau) / leaves,
        x = 0.215 * sin(a),
        z = 0.012 - 0.216 * cos(a);
      strand(head, "#ffda61", [
        [x, 1.728, z, 0.066],
        [x, 1.787, z, 0.04],
        [x, 1.86 + 0.04 * cos(2 * a), z, 0.002],
      ]);
      stripe(
        head,
        "#20c9b2",
        x * 1.17,
        z * 1.17,
        1.742,
        0.021,
        0.021,
        0.041,
        6,
      );
    }
    for (const side of [-1, 1])
      stripe(head, gold, 0.19 * side, -0.024, 1.492, 0.018, 0.018, 0.074);
  }
  if (moses || paul || elijah) {
    const sash = moses ? "#f7be54" : paul ? "#a6dded" : "#edab47";
    for (const side of [-1, 1]) {
      strand(spine, sash, [
        [side * 0.114, 0.97, 0.158, 0.024, 0.014],
        [side * 0.136, 1.26, 0.167, 0.032, 0.023],
        [side * 0.165, 1.41, 0.105, 0.05, 0.035],
        [side * 0.095, 1.476, 0.051, 0.051, 0.033],
      ]);
    }
    if (moses)
      strand(spine, leather, [
        [0.24, 0.95, 0.14, 0.022],
        [0.243, 1.67, 0.216, 0.026],
        [0.28, 1.795, 0.223, 0.031],
        [0.355, 1.829, 0.226, 0.036],
        [0.405, 1.756, 0.225, 0.023],
      ]);
    if (paul) {
      // Bound parchment scroll across his back.
      for (const side of [-1, 1])
        stripe(
          spine,
          "#fce8bb",
          0.087 * side,
          0.187,
          1.008,
          0.057,
          0.056,
          0.33,
          10,
        );
      stripe(spine, leather, 0, 0.183, 1.108, 0.155, 0.067, 0.06);
    }
    if (elijah) {
      stripe(head, "#f2a337", 0, 0.008, 1.691, 0.222, 0.216, 0.043);
      skinPart(
        spine,
        "#8b4823",
        0,
        0.095,
        [
          [1.16, 0.226, 0.085],
          [1.375, 0.29, 0.117],
          [1.464, 0.149, 0.067],
        ],
        18,
        0.13,
      );
    }
  }
  if (giant) {
    // Segmented armor and helmet. Keep the spear braced against the torso.
    const metal = palette
      ? palette[2]
      : roman
        ? "#949aa8"
        : palace
          ? "#cb8a31"
          : "#9c6134";
    skinPart(head, metal, 0, 0.01, [
      [1.73, 0.23, 0.226],
      [1.805, 0.222, 0.214],
      [1.89, 0.17, 0.164],
      [1.935, 0.035, 0.033],
    ]);
    for (const side of [-1, 1])
      skinPart(spine, metal, 0.244 * side, 0, [
        [1.278, 0.122, 0.138],
        [1.306, 0.128, 0.14],
        [1.421, 0.111, 0.115],
        [1.471, 0.055, 0.065],
      ]);
    for (let i = 0; i < 3; i++)
      stripe(
        spine,
        gold,
        0,
        0,
        1.058 + i * 0.078,
        0.224 + i * 0.009,
        0.156 + i * 0.007,
        0.024,
      );
    if (!roman) {
      strand(spine, leather, [
        [0.43, 0.24, 0.31, 0.02],
        [0.401, 1.18, 0, 0.025],
        [0.382, 2.14, -0.34, 0.023],
      ]);
      strand(spine, "#ffdf86", [
        [0.382, 2.14, -0.34, 0.025],
        [0.38, 2.23, -0.369, 0.07, 0.038],
        [0.378, 2.44, -0.44, 0.002],
      ]);
    } else {
      skinPart(
        spine,
        (a, j) => (j === 0 || j === 3 ? gold : "#a51c1b"),
        -0.365,
        0.055,
        [
          [0.475, 0.164, 0.09],
          [0.526, 0.21, 0.11],
          [1.224, 0.21, 0.11],
          [1.28, 0.165, 0.09],
        ],
        12,
      );
      stripe(spine, gold, -0.365, 0.163, 0.51, 0.027, 0.017, 0.738);
      strand(spine, gold, [
        [-0.365, 0.774, 0.165, 0.04],
        [-0.365, 0.898, 0.166, 0.12],
        [-0.365, 1.018, 0.165, 0.04],
      ]);
    }
  }
  const geo = new T.BufferGeometry();
  for (const [label, a, k] of [
    ["position", P, 3],
    ["color", C, 3],
    ["skinWeight", W, 4],
  ])
    geo.setAttribute(label, new T.Float32BufferAttribute(a, k));
  geo.setIndex(F);
  geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(I, 4));
  geo.computeVertexNormals();
  const mesh = new T.SkinnedMesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true }),
  );
  mesh.add(hips);
  mesh.bind(new T.Skeleton(bones));
  const clips = [];
  for (const [key, duration] of Object.entries({
    idle: 2,
    run: 1,
    jump: 0.42,
    land: 0.14,
    slide: 0.5,
    stumble: 0.8,
    caught: 1.1,
  })) {
    const times = [],
      positions = [],
      tracks = [],
      rot = bones.map(() => []);
    const samples =
      compact && (esther || guard || palette)
        ? key === "run"
          ? 40
          : 16
        : key === "run"
          ? 64
          : 20;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples,
        p = t * tau,
        drive = sin(p),
        running = key === "run",
        jump = key === "jump",
        land = key === "land",
        slide = key === "slide",
        trip = key === "stumble",
        caught = key === "caught",
        fall = caught && !giant;
      const ease = (v) => T.MathUtils.smootherstep(v, 0, 1);
      const impact = sin(PI * t),
        f = ease((t - 0.12) / 0.58),
        compression = land ? sin(PI * Math.sqrt(t)) : 0;
      const h = running
        ? 0.866 - 0.045 * cos(2 * p)
        : slide
          ? 0.183 + 0.009 * sin(p)
          : fall
            ? 0.899 - 0.391 * f
            : jump
              ? 0.867 + 0.037 * impact
              : trip
                ? 0.88 - 0.223 * impact
                : 0.934 + 0.008 * drive - 0.17 * compression;
      positions.push(0, h, 0);
      times.push(duration * t);
      function turn(label, x, y = 0, z = 0) {
        const idx = bones.findIndex((b) => b.name === label);
        rot[idx].push(
          ...new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray(),
        );
      }
      turn("Hips", 0);
      const tilt = running
        ? -0.235 + 0.035 * cos(2 * p)
        : jump
          ? -0.22 - 0.19 * impact
          : slide
            ? 1.04 + 0.038 * sin(p)
            : trip
              ? -0.65 * impact + 0.25 * sin(2 * p)
              : fall
                ? -0.94 * f
                : caught
                  ? -0.55 * impact
                  : -0.03 - 0.37 * compression;
      turn(
        "Spine",
        tilt,
        running ? 0.185 * drive : trip ? 0.31 * sin(p) : 0.025 * drive,
        trip ? 0.34 * impact : fall ? 0.24 * f : running ? 0.055 * cos(p) : 0,
      );
      turn("Head", -0.62 * tilt + (trip ? -0.25 * impact : 0), -0.09 * drive);
      turn(
        "Locks",
        slide ? 1.19 : -0.08 + (running ? 0.15 * cos(2 * p) : 0.066 * drive),
        0,
        0.12 * drive,
      );
      for (const s of [-1, 1]) {
        const tag = s < 0 ? "L" : "R";
        let z = s * 0.065,
          y = 0.1,
          ankle = 0,
          a = -0.13 + s * 0.038 * drive,
          e = 0.24,
          spread = 0.14;
        if (running) {
          // Foot follows the pavement at +6.4 units per cycle during stance.
          const u = (t + (s < 0 ? 0.5 : 0) + 0.0625) % 1;
          if (u <= 0.125) z = 6.4 * (u - 0.0625);
          else {
            const v = (u - 0.125) / 0.875;
            z = 0.4 * cos(v * PI) + 0.235 * sin(v * tau);
            y += 0.46 * sin(PI * v) ** 2 * (1 + 0.52 * cos(PI * v));
            ankle = -0.77 * sin(PI * v) ** 2 + 0.16 * sin(PI * v * 2);
          }
          a = 0.22 + s * 0.92 * sin(p + 0.09);
          e = 1.28 + 0.22 * s * drive;
        } else if (slide) {
          z = -0.83 + (s > 0 ? 0.157 + 0.025 * drive : 0);
          a = 0.57 + s * 0.18 * drive;
          e = 0.36;
          spread = 0.27;
        } else if (jump) {
          z = s * (0.19 + 0.27 * impact);
          y += Math.min(
            1.38 * impact,
            s > 0 ? 0.39 + 0.04 * sin(p) : 0.53 - 0.05 * sin(p),
          );
          a = 0.16 + s * (0.46 + 0.52 * impact);
          e = 1.2;
        } else if (land) {
          z = s * 0.13;
          a = -0.43 * compression;
          e = 0.88;
        } else if (trip) {
          z = s * (0.093 + 0.225 * impact);
          y += 0.194 * Math.max(0, s * sin(2 * p)) * impact;
          a = 0.64 * impact + s * 0.94 * sin(2 * p) * impact;
          e = 0.64;
          spread = 0.28 + impact * 0.9;
        } else if (fall) {
          z = s * 0.042 + 0.49 * f;
          a = 1.98 * f + 0.22 * sin(p);
          spread = 0.24 + 0.53 * impact;
          e = 0.56;
        } else if (caught) {
          a = 1.73 * impact;
          e = 0.37;
          spread = 0.3;
        }
        // Two equal-length links, expressed as local pitch at hip, knee and ankle.
        const bend = Math.acos(Math.min(1, Math.hypot(z, h - y) / 0.86)),
          pitch = Math.atan2(-z, h - y);
        turn("Thigh" + tag, pitch + bend);
        turn("Shin" + tag, -2 * bend);
        turn("Foot" + tag, ankle - pitch + bend);
        turn("Arm" + tag, a, 0, s * spread);
        turn("Fore" + tag, e, -s * 0.18);
        turn("Hand" + tag, 0.045);
      }
    }
    for (const [j, b] of bones.entries())
      tracks.push(
        new T.QuaternionKeyframeTrack(b.name + ".quaternion", times, rot[j]),
      );
    tracks.push(new T.VectorKeyframeTrack("Hips.position", times, positions));
    clips.push(new T.AnimationClip(key, duration, tracks));
  }
  const data = await new GLTFExporter().parseAsync(mesh, {
    binary: true,
    animations: clips,
  });
  fs.writeFileSync(
    (guard ? "public/art/" : folder) + name + ".glb",
    Buffer.from(data),
  );
  console.log(name, F.length / 3, data.byteLength);
}
