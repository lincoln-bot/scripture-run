import * as T from "three";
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
  function pool(template: T.Group, length: number) {
    const tiles = Array.from(
      { length: Math.ceil((reach + 12) / length) + 1 },
      () => template.clone(),
    );
    root.add(...tiles);
    return (distance: number) => {
      const start = (distance % length) + 12;
      for (let i = 0; i < tiles.length; i++) {
        const z = start - i * length;
        tiles[i].position.z = z;
        tiles[i].visible = z >= -reach;
      }
    };
  }
  const roads = pool(road(paving, compact), 24);
  const houses = pool(town(walls, compact), 48);
  return {
    root,
    update(distance: number) {
      roads(distance);
      houses(distance);
    },
  };
}
