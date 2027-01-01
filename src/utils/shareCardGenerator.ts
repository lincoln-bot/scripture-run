import { encode } from "uqr";
import type { Runner } from "../roster";

export interface CardStats {
  hero: Runner;
  score: number;
  distance: number;
  coins: number;
  revives: number;
  isNewRecord: boolean;
}
const colors: Record<Runner["name"], string> = {
  Joshua: "#72ffaf",
  Deborah: "#62ffd0",
  Peter: "#75ceff",
  Solomon: "#ffc147",
  Ruth: "#ee895a",
  Joseph: "#24ccdc",
  Nehemiah: "#aabcdd",
  Gideon: "#ff9963",
  David: "#64f3d6",
  Samson: "#ff926e",
  Daniel: "#a2ceff",
  Jonah: "#76dcff",
  Moses: "#ffca56",
  Elijah: "#ffa075",
  Esther: "#f0a8ff",
  Paul: "#ff9ba4",
};
const format = (n: number) => Math.floor(n).toLocaleString("en-US");
export function challenge(s: CardStats) {
  return `I just scored ${format(s.score)} points (${format(s.distance)}m) in Scripture Run! Can you beat my record? Play here:`;
}

// Everything is drawn locally, including the ribbon icons (emoji fonts vary on Android).
export async function generateShareCard(s: CardStats): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) throw Error("Canvas unavailable");
  await Promise.allSettled([
    document.fonts.load("900 80px Cinzel"),
    document.fonts.load('700 80px "Barlow Condensed"'),
  ]);
  const ink = "#231329",
    gold = "#ffce64",
    ivory = "#fff6da",
    accent = colors[s.hero.name];
  type Paint = string | CanvasGradient;
  function gradient(top: number, bottom: number, ...colors: string[]) {
    const fill = g!.createLinearGradient(0, top, 0, bottom);
    colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
    return fill;
  }
  function path(d: string, fill: Paint) {
    g!.fillStyle = fill;
    g!.fill(new Path2D(d));
  }
  function box(x: number, y: number, w: number, h: number, fill: Paint, r = 0) {
    g!.beginPath();
    g!.roundRect(x, y, w, h, r);
    g!.fillStyle = fill;
    g!.fill();
  }
  function circle(x: number, y: number, r: number, fill: Paint) {
    g!.beginPath();
    g!.arc(x, y, r, 0, Math.PI * 2);
    g!.fillStyle = fill;
    g!.fill();
  }
  function text(
    value: string,
    y: number,
    size: number,
    color: Paint,
    x = 540,
    width = 930,
    serif = false,
  ) {
    g!.font = serif
      ? `900 ${size}px Cinzel,serif`
      : `700 ${size}px "Barlow Condensed",sans-serif`;
    g!.fillStyle = color;
    g!.textAlign = "center";
    g!.fillText(value, x, y, width);
  }
  box(
    0,
    0,
    1080,
    1920,
    gradient(0, 754, "#210f39", "#632453", "#ed6850", "#ffb545", "#ffe598"),
  );
  g.save();
  g.translate(540, 650);
  for (let i = 0; i < 32; i++) {
    g.rotate(Math.PI / 16);
    path("M0 0 L-46 -620 H46 Z", "#ffec9e12");
  }
  g.restore();
  const glow = g.createRadialGradient(540, 650, 120, 540, 650, 420);
  glow.addColorStop(0, "#ffed8ebb");
  glow.addColorStop(1, "#ffbf4700");
  circle(540, 650, 420, glow);
  circle(540, 650, 177, "#fff3af");
  for (const side of [0, 1]) {
    g.save();
    if (side) {
      g.translate(1080, 0);
      g.scale(-1, 1);
    }
    for (let i = 0; i < 11; i++) {
      const x = i * 49,
        y = 586 + i * 14 + ((i * 53) % 76) + side * 26;
      box(x, y, 61, 245, "#e8873f");
      if (i % 3 === 0) circle(x + 26, y, 25, "#e8873f");
    }
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(i * 100, 640 + i * 27);
      path("M0 225 V0 H101 V225 H86 V76 A35 35 0 0 0 16 76 V225Z", "#aa4640");
      box(0, -8, 101, 11, "#c6593d");
      g.restore();
    }
    g.translate(side ? 87 : 54, 842);
    g.scale(side ? 0.86 : 1, side ? 0.86 : 1);
    path("M-34 0 Q83 -160 94 -343 L111 -343 Q107 -150 20 0Z", "#512039");
    g.translate(100, -340);
    for (const angle of [-2.85, -2.15, -1.42, -0.75, -0.2, 0.45, 1.03]) {
      g.save();
      g.rotate(angle);
      path(
        "M0 0 Q93 -78 182 25 Q147 6 131 6 L124 -7 L124 5 L91 0 L78 -12 L82 1 Q40 -1 0 10Z",
        "#512039",
      );
      g.restore();
    }
    g.restore();
  }
  path(
    "M0 756 Q170 827 343 782 Q539 741 719 781 Q903 824 1080 756 V1920 H0Z",
    gradient(764, 1920, "#491932", "#25122b", "#160f22"),
  );
  // A flowing cape, tunic and sandals silhouetted against the sun.
  function runner(fill: Paint) {
    circle(37, -102, 24, fill);
    path(
      "M14 -90 Q-2 -80 -20 -51 L-77 -45 L-115 7 L-101 15 L-61 -23 L-37 -20 L-62 26 L-22 40 L13 4 L32 -43 L71 -14 L119 -63 L109 -73 L72 -46 L36 -80 Z",
      fill,
    );
    path(
      "M-41 5 L-83 63 L-159 44 L-172 70 L-90 94 Q-66 102 -51 82 L-8 33 L31 48 L82 122 L118 111 L111 99 L95 99 L54 28 L-4 -9Z",
      fill,
    );
  }
  g.save();
  g.translate(540, 644);
  path("M14 -79 Q-33 -107 -65 -83 T-159 -66 Q-97 -18 -47 -53 L-6 -56Z", accent);
  runner(ink);
  path("M-43 -11 L4 5 L-1 15 L-48 0Z", accent);
  g.restore();
  const metal = gradient(306, 417, "#fff6ae", "#ffce51", "#ff992c");
  path(
    "M486 122 L474 65 L515 95 L540 57 L565 95 L606 65 L594 122Z M486 130 H594 V139 H486Z",
    gold,
  );
  box(534, 24, 12, 40, gold);
  box(523, 35, 34, 10, gold);
  for (const x of [220, 603]) box(x, 107, 257, 3, "#ffd68699");
  g.shadowColor = "#200722ab";
  g.shadowOffsetY = 7;
  g.shadowBlur = 9;
  text("SCRIPTURE RUN", 251, 94, ivory, 540, 950, true);
  g.shadowColor = "transparent";
  path("M25 344 H1055 L1019 396 L1055 450 H25 L61 396Z", "#c85b27");
  box(98, 306, 884, 112, metal, 9);
  g.save();
  g.translate(185, 362);
  if (s.isNewRecord) {
    path(
      "M-22 -32 H22 Q22 3 5 9 V20 H20 V29 H-20 V20 H-5 V9 Q-22 3 -22 -32Z",
      ink,
    );
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.stroke(new Path2D("M-20 -24 H-33 Q-31 2 -12 1 M20 -24 H33 Q31 2 12 1"));
  } else {
    g.scale(0.24, 0.24);
    runner(ink);
  }
  g.restore();
  text(
    s.isNewRecord ? "NEW PERSONAL RECORD!" : "RUN COMPLETE!",
    384,
    65,
    ink,
    585,
    675,
  );
  text("HERO: " + s.hero.name.toUpperCase(), 859, 60, accent);
  text("Outran " + s.hero.chaser, 918, 45, ivory);
  box(135, 965, 810, 2, "#ffcc7744");
  text("F I N A L   S C O R E", 1045, 46, gold);
  g.shadowColor = "#100517";
  g.shadowOffsetY = 12;
  g.shadowBlur = 13;
  text(format(s.score), 1254, 248, gradient(1070, 1260, "#fff9c7", "#ffc144"));
  const values = [
    format(s.distance) + "m",
    format(s.coins),
    s.revives + " Saved",
  ];
  values.forEach((value, i) =>
    text(value, 1401, 83, ivory, 210 + 330 * i, 302),
  );
  g.shadowColor = "transparent";
  for (const x of [375, 705]) box(x, 1344, 2, 106, "#ffcd7455");
  ["DISTANCE", "GOLD SHEKELS", "SCRIPTURE REVIVES"].forEach((v, i) =>
    text(v, 1461, 37, gold, 210 + i * 330, 300),
  );
  box(54, 1520, 972, 322, gold, 62);
  box(58, 1524, 964, 314, gradient(1520, 1842, "#6c321f", "#35182a"), 58);
  text("Can you beat my score?", 1622, 62, ivory, 392, 604);
  text("Scan to play for free", 1696, 48, "#ffd5ac", 392, 604);
  text(window.location.origin, 1770, 49, gold, 392, 604);
  // Integer modules and a four-module quiet zone survive image rescaling.
  const qr = encode(window.location.origin, { ecc: "Q", border: 4 });
  const unit = Math.floor(270 / qr.size);
  const left = 860 - Math.floor((qr.size * unit) / 2),
    top = 1681 - Math.floor((qr.size * unit) / 2);
  box(722, 1543, 276, 276, "#fff", 20);
  g.fillStyle = ink;
  qr.data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) g.fillRect(left + x * unit, top + y * unit, unit, unit);
    }),
  );
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("PNG export failed"))),
      "image/png",
    ),
  );
  canvas.width = canvas.height = 0;
  return new File([blob], "scripture-run-score.png", { type: "image/png" });
}
