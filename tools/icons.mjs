import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
const source = readFileSync("public/icons/emblem.svg", "utf8");
writeFileSync("public/favicon.svg", source);
for (const [name, size] of [
  ["icon-192", 192],
  ["icon-512", 512],
  ["apple-touch-icon", 180],
  ["icon-maskable-512", 512],
]) {
  // Full-bleed background, with the runner and coin trail inside Android's 40% radius.
  const svg = name.includes("maskable")
    ? source
        .replace(
          '<g id="hero">',
          '<g transform="translate(94 88) scale(.62)"><g id="hero">',
        )
        .replace("</svg>", "</g></svg>")
    : source;
  await sharp(Buffer.from(svg), { density: 288 })
    .resize(size, size)
    .flatten({ background: "#1c1917" })
    .png()
    .toFile("public/" + name + ".png");
}
