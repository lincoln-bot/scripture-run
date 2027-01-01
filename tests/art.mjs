import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const asset = (name) =>
  readFile(
    new URL(
      "../public/" +
        (/^(compact\/)?(David|Samson|Daniel|Jonah|Moses|Elijah|Esther|Paul|Joshua|Deborah|Peter|Gideon|Solomon|Ruth|Joseph|Nehemiah|Goliath)\./.test(
          name,
        )
          ? "models/"
          : "art/") +
        name,
      import.meta.url,
    ),
  );
for (const name of [
  "David",
  "Goliath",
  "Samson",
  "Daniel",
  "Jonah",
  "Lions",
  "Chariot",
  "Wave",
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
  "Pharaoh",
  "Royal",
  "Palace",
  "Centurion",
  "Rebel",
  "Harvester",
  "Potiphar",
  "Raider",
  ...[
    "David",
    "Goliath",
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
  ].map((name) => "compact/" + name),
])
  test(
    name + " contains skinned meshes and self-contained skeletal clips",
    async () => {
      const bytes = await asset(name + ".glb");
      if (name.startsWith("compact/")) assert.ok(bytes.length < 275000);
      assert.equal(bytes.toString("ascii", 0, 4), "glTF");
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const doc = JSON.parse(
        bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
      );
      assert.ok(
        doc.nodes.some((n) => n.mesh !== undefined && n.skin !== undefined),
      );
      const joints = new Set(doc.skins.flatMap((s) => s.joints));
      assert.ok(joints.size >= 11);
      assert.ok((doc.images ?? []).every((i) => i.bufferView !== undefined));
      for (const clip of [
        "idle",
        "run",
        "jump",
        "slide",
        "stumble",
        "caught",
      ]) {
        const anim = doc.animations.find((a) => a.name === clip);
        assert.ok(
          anim.channels.some(
            (ch) =>
              joints.has(ch.target.node) &&
              ch.target.path === "rotation" &&
              doc.accessors[anim.samplers[ch.sampler].input].count > 1,
          ),
          clip,
        );
      }
    },
  );
test("stone and paving each ship with three compressed maps", async () => {
  for (const name of ["sandstone_blocks_05", "cobblestone_floor_01"]) {
    for (const suffix of ["diff", "nor_gl", "rough"]) {
      const bytes = await asset(name + "_" + suffix + ".webp");
      if (name.startsWith("compact/")) assert.ok(bytes.length < 275000);
      assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    }
  }
});
