import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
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
    return {
      file: file.startsWith("/audio/") ? file : "/audio/playlist/" + file,
      title:
        typeof entry === "string" ? file.replace(/\.mp3$/i, "") : entry.title,
    };
  })
  .filter((t) => existsSync("public" + t.file));
if (!tracks.length && existsSync("public/audio/music.mp3"))
  tracks.push({ file: "/audio/music.mp3", title: "Original game mix" });
export default defineConfig({
  base: "/",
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
            'src="/favicon.svg"',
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
        execFileSync(process.execPath, ["tools/android.mjs"]);
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "inline",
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
        "audio/**/*",
      ],
      manifest: {
        id: "/",
        scope: "/",
        start_url: "/",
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
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-maskable-512.png",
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
        ],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  define: {
    __PLAYLIST__: JSON.stringify(tracks),
    __OVERRIDES__: JSON.stringify(
      readdirSync("public/audio").filter((f) =>
        ["lord-help-me.mp3", "jesus.mp3"].includes(f),
      ),
    ),
  },
});
