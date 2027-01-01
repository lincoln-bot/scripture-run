import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { AnimationMixer, Box3, Vector3 } from "three";
import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { pursuit } from "../src/pursuit.ts";
import { config as c } from "../src/config.ts";
test("normal pursuit hides after the two protected seconds", () => {
  for (const phase of ["menu", "running", "gameOver"])
    assert.equal(pursuit(phase, 0, 0, 0), -1);
  assert.equal(pursuit("stumbling", 0, 0, 0), 1);
  for (const phase of ["quiz", "countdown"])
    assert.equal(pursuit(phase, 1, 0, 1), 1);
  assert.equal(pursuit("running", 0, 2, 1), 1);
  assert.ok(
    pursuit("running", 0, 0.25, 1) < 1 && pursuit("running", 0, 0.25, 1) > 0,
  );
  assert.equal(pursuit("running", 0, 0, 1), -1);
  assert.equal(pursuit("caught", c.caught, 0, 2), 0);
  assert.equal(pursuit("caught", 0, 0, 2), 1);
});
for (const name of [
  "David",
  "Samson",
  "Daniel",
  "Jonah",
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
]) {
  test(name + " planted feet and animated clearance", async () => {
    const bytes = await readFile(
      new URL("../public/models/" + name + ".glb", import.meta.url),
    );
    const { scene, animations } = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      "",
    );
    const mixer = new AnimationMixer(scene);
    for (const key of ["run", "jump", "slide", "land", "stumble", "caught"]) {
      mixer.stopAllAction();
      const clip = animations.find((a) => a.name === key);
      mixer.clipAction(clip).play();
      let high = 0,
        low = 99;
      for (let i = 0; i < 32; i++) {
        mixer.setTime((clip.duration * i) / 32);
        scene.updateMatrixWorld(true);
        const box = new Box3().setFromObject(scene, true);
        high = Math.max(high, box.max.y);
        low = Math.min(low, box.min.y);
        if (key === "run") {
          for (const track of clip.tracks) {
            const n = track.getValueSize();
            for (let j = 0; j < n; j++)
              assert.ok(
                Math.abs(
                  track.values[j] - track.values[track.values.length - n + j],
                ) < 1e-5,
              );
          }
          if (i <= 2 || i >= 30) {
            const pos = scene
              .getObjectByName("FootR")
              .getWorldPosition(new Vector3());
            assert.ok(Math.abs(pos.y - 0.1) < 0.005);
            assert.ok(
              Math.abs(pos.z - ((i > 16 ? i - 32 : i) / 32) * 6.4) < 0.005,
            );
          }
        }
      }
      assert.ok(low > -0.012, key + " clips road " + low);
      if (key === "slide") assert.ok(high < 1.177);
    }
  });
}

test("surge pursuit closes from its current position on a hit", () => {
  const near = pursuit("running", 0, 0, 0, 4);
  assert.ok(near > 0);
  assert.equal(pursuit("stumbling", c.stumble, 0, 0, 4), near);
  assert.equal(pursuit("caught", c.caught, 0, 2, 4), near);
  assert.equal(pursuit("stumbling", 0, 0, 0, 4), 1);
});
