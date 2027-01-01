// Run with the Vite dev server on port 3553. Render small menu portraits
// once from the original rigs, without loading all rigs on the phone.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { runners } from "../src/roster.ts";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.route("**/portrait-studio", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Portrait studio</title>",
    }),
  );
  await page.goto(
    (process.env.URL || "http://localhost:3553") + "/portrait-studio",
  );
  const images = await page.evaluate(
    async (names) => {
      const T = await import("/node_modules/three/build/three.module.js");
      const { GLTFLoader } =
        await import("/node_modules/three/examples/jsm/loaders/GLTFLoader.js");
      const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setSize(192, 160);
      const scene = new T.Scene(),
        camera = new T.OrthographicCamera(-0.31, 0.31, 0.258, -0.258, 0.1, 10);
      camera.position.set(0.66, 1.68, -3);
      camera.lookAt(0, 1.605, 0);
      scene.add(new T.HemisphereLight(0xfff4ec, 0xffc6ae, 1.75));
      const key = new T.DirectionalLight(0xffedd5, 2.65),
        rim = new T.DirectionalLight(0xffbe55, 3.4);
      key.position.set(3, 5, -7);
      rim.position.set(-3, 3, 3);
      scene.add(key, rim);
      const photos = {};
      for (const name of names) {
        const model = await new GLTFLoader().loadAsync(
          "/models/" + name + ".glb",
        );
        scene.add(model.scene);
        renderer.render(scene, camera);
        photos[name] = renderer.domElement
          .toDataURL("image/webp", 0.95)
          .split(",")[1];
        scene.remove(model.scene);
      }
      return photos;
    },
    runners
      .filter(
        (r) =>
          !process.argv.includes("--prestige") ||
          r.cost === 45000 ||
          ["Joseph", "Ruth", "Nehemiah"].includes(r.name),
      )
      .filter(
        (r) =>
          !process.argv.includes("--quests") ||
          ["Joshua", "Deborah", "Peter", "Gideon"].includes(r.name),
      )
      .map((r) => r.name),
  );
  mkdirSync("public/portraits", { recursive: true });
  for (const [name, data] of Object.entries(images))
    writeFileSync(
      "public/portraits/" + name + ".webp",
      Buffer.from(data, "base64"),
    );
} finally {
  await browser.close();
}
