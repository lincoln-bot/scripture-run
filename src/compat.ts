import * as T from "three";

// Minimal depth-buffered 3D path for browsers with WebGL2 disabled. Shares
// course meshes, skinning, camera, input and simulation with the GPU renderer.
export function softwareRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let w = 0,
    h = 0,
    frame: ImageData,
    pixels: Uint32Array,
    depth: Float32Array;
  const view = new T.Matrix4(),
    matrix = new T.Matrix4(),
    instance = new T.Matrix4();
  const p = new T.Vector3(),
    color = new T.Color();
  let vertices = new Float32Array(4096);
  function triangle(a: number, b: number, c: number, rgb: number) {
    const ax = vertices[a],
      ay = vertices[a + 1],
      az = vertices[a + 2];
    const bx = vertices[b],
      by = vertices[b + 1],
      bz = vertices[b + 2];
    const cx = vertices[c],
      cy = vertices[c + 1],
      cz = vertices[c + 2];
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      x1 = Math.min(w - 1, Math.max(ax, bx, cx));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      y1 = Math.min(h - 1, Math.max(ay, by, cy));
    if (x0 > x1 || y0 > y1) return;
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(area) < 0.005) return;
    const du = (by - cy) / area,
      dv = (cy - ay) / area;
    for (let y = y0; y <= y1; y++) {
      let u = du * (x0 - cx) + ((cx - bx) * (y - cy)) / area,
        v = dv * (x0 - cx) + ((ax - cx) * (y - cy)) / area;
      for (let x = x0, i = y * w + x; x <= x1; x++, i++, u += du, v += dv) {
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        const z = cz + u * (az - cz) + v * (bz - cz);
        if (z > depth[i]) {
          pixels[i] = rgb;
          depth[i] = z;
        }
      }
    }
  }
  function draw(mesh: T.Mesh) {
    const g = mesh.geometry,
      pos = g.attributes.position,
      colors = g.attributes.color,
      normals = g.attributes.normal;
    if (!pos || !colors) return;
    const mat = mesh.material as T.MeshStandardMaterial;
    if (mat.opacity < 0.5) return;
    if (vertices.length < pos.count * 3)
      vertices = new Float32Array(pos.count * 3);
    const e = matrix.elements;
    let visible = false;
    for (let i = 0, k = 0; i < pos.count; i++, k += 3) {
      if (mesh instanceof T.SkinnedMesh) mesh.getVertexPosition(i, p);
      else p.fromBufferAttribute(pos, i);
      const { x, y, z } = p;
      const den = e[3] * x + e[7] * y + e[11] * z + e[15];
      const inv = 1 / Math.max(0.08, den);
      vertices[k] =
        (1 + (e[0] * x + e[4] * y + e[8] * z + e[12]) * inv) * w * 0.5;
      vertices[k + 1] =
        (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * inv) * h * 0.5;
      vertices[k + 2] = den <= 0 ? 0 : inv;
      if (den > 0 && den < 54) visible = true;
    }
    if (!visible) return;
    const idx = g.index?.array;
    for (let i = 0; i < (idx?.length ?? pos.count); i += 3) {
      const a = idx ? idx[i] : i,
        b = idx ? idx[i + 1] : i + 1,
        c = idx ? idx[i + 2] : i + 2;
      if (!vertices[a * 3 + 2] && !vertices[b * 3 + 2] && !vertices[c * 3 + 2])
        continue;
      const light = 0.73 + 0.21 * normals.getY(a) + 0.12 * normals.getX(a);
      color
        .fromBufferAttribute(colors, a)
        .multiplyScalar(light * (mat.map ? 0.67 : 1))
        .convertLinearToSRGB();
      triangle(
        a * 3,
        b * 3,
        c * 3,
        0xff000000 |
          ((color.b * 255) << 16) |
          ((color.g * 255) << 8) |
          (color.r * 255),
      );
    }
  }
  return {
    domElement: canvas,
    software: true,
    extensions: { has: () => false },
    setPixelRatio() {},
    setSize(width: number, height: number) {
      const scale = Math.min(1, 450 / Math.max(1, width, height));
      w = canvas.width = Math.max(1, Math.round(width * scale));
      h = canvas.height = Math.max(1, Math.round(height * scale));
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      frame = ctx.createImageData(w, h);
      pixels = new Uint32Array(frame.data.buffer);
      depth = new Float32Array(w * h);
    },
    getDrawingBufferSize(size: T.Vector2) {
      return size.set(w, h);
    },
    render(scene: T.Scene, camera: T.Camera) {
      if (!w) return;
      pixels.fill(0);
      depth.fill(0);
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      scene.traverseVisible((obj) => {
        if (!(obj instanceof T.Mesh)) return;
        if (obj instanceof T.InstancedMesh) {
          for (let i = 0; i < obj.count; i++) {
            obj.getMatrixAt(i, instance);
            matrix.multiplyMatrices(view, obj.matrixWorld).multiply(instance);
            draw(obj);
          }
        } else {
          matrix.multiplyMatrices(view, obj.matrixWorld);
          draw(obj);
        }
      });
      ctx.putImageData(frame, 0, 0);
    },
  };
}
