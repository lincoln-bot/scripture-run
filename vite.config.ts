import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { readdirSync } from "node:fs";
export default defineConfig({
  build: { target: "es2020" },
  plugins: [react(), tailwind()],
  define: {
    __OVERRIDES__: JSON.stringify(
      readdirSync("public/audio").filter((f) =>
        ["music.mp3", "lord-help-me.mp3", "jesus.mp3"].includes(f),
      ),
    ),
  },
});
