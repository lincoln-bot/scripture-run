import * as T from "three";

// Bake warm directional light once into shared street vertices. Leave the
// animated characters on the normal lighting path so their poses read clearly.
export function shadeStreet(root: T.Group) {
  const baked = new Set<T.BufferGeometry>();
  const materials = new Map<T.Material, T.MeshBasicMaterial>();
  root.traverse((obj) => {
    if (
      !(obj instanceof T.Mesh) ||
      !(obj.material instanceof T.MeshStandardMaterial)
    )
      return;
    const m = obj.material;
    // Junction arrows animate their original material's opacity.
    if (m.transparent) return;
    let flat = materials.get(m);
    if (!flat) {
      flat = new T.MeshBasicMaterial({
        map: m.map,
        vertexColors: true,
        side: m.side,
        toneMapped: false,
      });
      materials.set(m, flat);
    }
    obj.material = flat;
    const g = obj.geometry as T.BufferGeometry;
    if (baked.has(g)) return;
    baked.add(g);
    const { color, normal } = g.attributes;
    for (let i = 0; i < color.count; i++) {
      const sun = Math.max(
        0,
        0.62 * normal.getX(i) + 0.61 * normal.getY(i) - 0.49 * normal.getZ(i),
      );
      const level = 0.68 + 0.46 * sun + 0.1 * normal.getY(i);
      color.setXYZ(
        i,
        color.getX(i) * level * 1.1,
        color.getY(i) * level * 0.94,
        color.getZ(i) * level * 0.86,
      );
    }
  });
}
