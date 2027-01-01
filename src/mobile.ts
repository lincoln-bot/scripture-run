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
  return Array.from(materials.values());
}

// Three's compile traverses hidden children, but doesn't upload their buffers.
// A scissored pass uploads the hidden biome, skinned pursuer and FX before
// the launch cover goes away. Never expose this pass to the player.
export function warmScene(
  gl: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.Camera,
) {
  // The scissored render compiles and uploads every material in one pass.
  const hidden: T.Object3D[] = [],
    culled: T.Object3D[] = [];
  const rect = gl.getScissor(new T.Vector4());
  const scissor = gl.getScissorTest();
  try {
    scene.traverse((obj) => {
      if (!obj.visible) {
        hidden.push(obj);
        obj.visible = true;
      }
      if (obj.frustumCulled) {
        culled.push(obj);
        obj.frustumCulled = false;
      }
    });
    gl.setScissorTest(true);
    gl.setScissor(0, 0, 1, 1);
    gl.render(scene, camera);
  } finally {
    for (const obj of hidden) obj.visible = false;
    for (const obj of culled) obj.frustumCulled = true;
    gl.setScissor(rect);
    gl.setScissorTest(scissor);
  }
}
