import * as T from "three";
import { landscapes, transition } from "./biomes";
import { config as c } from "./config";
import { town, road } from "./models";

// Recycle identical street sections behind the camera. Positions stay local
// to the runner even on very long runs.
export function track(
  paving: T.MeshStandardMaterial,
  walls: T.MeshStandardMaterial,
  compact = false,
) {
  const root = new T.Group();
  const reach = compact ? 49 : 78;
  function pool(
    template: T.Group,
    length: number,
    kind: "paving" | "city" | "terrain",
  ) {
    const tiles = Array.from(
      { length: Math.ceil((reach + 12) / length) + 1 },
      () => template.clone(),
    );
    // The original geometry runs from -length to 0. Anchor the group
    // near its leading edge so its origin wraps at +20 without a seam.
    const shift = length + 12 - c.recycleBehind;
    // Each template owns its geometry, shared by all its pooled copies.
    for (const mesh of template.children)
      if (mesh instanceof T.Mesh) mesh.geometry.translate(0, 0, shift);
    root.add(...tiles);
    return (distance: number, sea = 0, sinai = 0, calm = false) => {
      const start = (distance % length) + 12;
      for (let i = 0; i < tiles.length; i++) {
        const z = start - i * length;
        tiles[i].position.z = z - shift;
        const tile = tiles[i];
        tile.visible = z >= -reach;
        if (kind === "city") {
          // Let the last gate pass behind the camera. No sinking arch over the lanes.
          tile.visible &&= distance - z < c.seaStart;
        } else if (kind === "terrain") {
          tile.visible &&= sea > 0 || sinai > 0;
          if (!tile.visible) continue;
          const sand = tile.children[0],
            water = tile.children[1],
            cliffs = tile.children[2];
          water.visible = sand.visible = sea > 0;
          cliffs.visible = sinai > 0;
          cliffs.position.y = -12 * (1 - sinai);
          water.scale.y =
            0.02 +
            sea * (0.98 + 0.021 * (calm ? 0 : Math.sin(distance * 0.35)));
        }
      }
    };
  }
  const land = landscapes(compact);
  const sides = pool(land, 24, "terrain");
  const sand = (land.children[0] as T.Mesh).material as T.Material,
    water = (land.children[1] as T.Mesh).material as T.Material;
  const roads = pool(road(paving, compact), 24, "paving");
  const houses = pool(town(walls, compact), 48, "city");
  return {
    root,
    update(distance: number, calm = false) {
      roads(distance);
      const sea = transition(distance, c.seaStart),
        sinai = transition(distance, c.sinaiStart);
      sand.opacity = sea - sinai;
      water.opacity = 0.89 * sand.opacity;
      houses(distance);
      sides(distance, sea - sinai, sinai, calm);
    },
  };
}
