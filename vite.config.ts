import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { VitePWA } from "vite-plugin-pwa";
// Compile local track metadata into both launch pages. No startup fetch.
const folder = "public/audio/playlist";
const manifest = folder + "/playlist.json";
const entries: (string | { file: string; title: string })[] = existsSync(
  manifest,
)
  ? JSON.parse(readFileSync(manifest, "utf8"))
  : existsSync(folder)
    ? readdirSync(folder).filter((f) => f.endsWith(".mp3"))
    : [];
const tracks = entries
  .map((entry) => {
    const file = typeof entry === "string" ? entry : entry.file;
    if (file.split("/").includes(".."))
      throw new Error("Invalid playlist path");
    return {
      file: file.startsWith("/audio/")
        ? "." + file
        : file.startsWith("./audio/")
          ? file
          : "./audio/playlist/" + file,
      title:
        typeof entry === "string" ? file.replace(/\.mp3$/i, "") : entry.title,
    };
  })
  .filter((t) => existsSync("public/" + t.file));
if (!tracks.length && existsSync("public/audio/music.mp3"))
  tracks.push({ file: "./audio/music.mp3", title: "Original game mix" });
export default defineConfig(({ mode, command }) => {
  const portal = loadEnv(mode, process.cwd()).VITE_PORTAL_MODE === "true";
  const compact = command === "build" && (portal || mode !== "site");
  const compress = compact && !spawnSync("ffmpeg", ["-version"]).error;
  const playlist = compact && !compress ? [] : tracks;
  // Keep the original files intact. The last possible 3 s fade ends at 78 s.
  const clips = new Map<string, Buffer>();
  if (compact) {
    for (const { file } of playlist) {
      clips.set(
        file,
        execFileSync(
          "ffmpeg",
          [
            "-loglevel",
            "error",
            "-i",
            "public/" + file,
            "-t",
            "80",
            "-map_metadata",
            "-1",
            "-vn",
            "-b:a",
            "96k",
            "-f",
            "mp3",
            "pipe:1",
          ],
          { maxBuffer: 2_000_000 },
        ),
      );
    }
  }
  if (compact && !compress)
    console.warn(
      "FFmpeg unavailable. Using the built-in instrumental for this compact build.",
    );
  return {
    base: "./",
    // The Android recovery page embeds the complete single-entry bundle.
    build: { target: "es2020", chunkSizeWarningLimit: 1400 },
    plugins: [
      react(),
      tailwind(),
      {
        name: "inline-launch-emblem",
        transformIndexHtml: {
          order: "pre",
          handler(html) {
            const icon = readFileSync("public/icons/emblem.svg", "base64");
            return html.replace(
              'src="./favicon.svg"',
              'src="data:image/svg+xml;base64,' + icon + '"',
            );
          },
        },
      },
      {
        name: "android-recovery-page",
        apply: "build",
        // Materialize the bundled launch page before Workbox scans dist.
        writeBundle() {
          if (compact) {
            for (const name of readdirSync("dist"))
              if (name.endsWith(".apk")) rmSync("dist/" + name);
            for (const name of readdirSync("dist/models"))
              if (name.endsWith(".glb")) rmSync("dist/models/" + name);
            for (const { file } of tracks) {
              const out = "dist/" + file;
              const clip = clips.get(file);
              if (clip) writeFileSync(out, clip);
              else rmSync(out, { force: true });
            }
            writeFileSync(
              "dist/audio/playlist/playlist.json",
              JSON.stringify(playlist),
            );
          }
          execFileSync(process.execPath, ["tools/android.mjs"]);
        },
      },
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: false,
        disable: portal,
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",
        includeAssets: [
          "favicon.svg",
          "icons/*.svg",
          "art/stars.svg",
          "icon-*.png",
          "apple-touch-icon.png",
          "**/*.{woff,woff2,ttf,otf}",
        ],
        manifest: {
          id: "./",
          scope: "./",
          start_url: "./",
          name: "Scripture Run",
          short_name: "Scripture Run",
          description:
            "A Christian 3D endless runner with Bible trivia second chances.",
          theme_color: "#d97706",
          background_color: "#1c1917",
          display: "standalone",
          orientation: "portrait",
          icons: [
            {
              src: "./icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "./icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "./icon-maskable-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
        injectManifest: {
          rollupFormat: "iife",
          globPatterns: [
            "**/*.{html,js,css,glb,webp}",
            "assets/*.{woff,woff2,ttf,otf}",
            "audio/**/*.{mp3,wav,ogg,m4a,json}",
          ],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        },
      }),
    ],
    define: {
      "import.meta.env.VITE_COMPACT_EXPORT": JSON.stringify(String(compact)),
      __PLAYLIST__: JSON.stringify(playlist),
      __OVERRIDES__: JSON.stringify(
        readdirSync("public/audio").filter((f) =>
          ["lord-help-me.mp3", "jesus.mp3"].includes(f),
        ),
      ),
    },
  };
});
