import * as T from "three";

// Minimal depth-buffered 3D path for browsers with WebGL2 disabled. Shares
// course meshes, skinning, camera, input and simulation with the GPU renderer.
export function softwareRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let longestSide = 360,
    fastSamples = 0;
  let w = 0,
    h = 0,
    frame: ImageData,
    pixels: Uint32Array,
    depth: Float32Array;
  const view = new T.Matrix4(),
    matrix = new T.Matrix4(),
    instance = new T.Matrix4();
  const color = new T.Color();
  const paint = new WeakMap<T.BufferGeometry, Uint32Array>();
  // Flat-shaded scenery duplicates a corner for every adjacent face.
  // Project each distinct position once while keeping the per-face palette.
  const compact = new WeakMap<
    T.BufferGeometry,
    { xyz: Float32Array; indices: Uint32Array }
  >();
  function indexPositions(g: T.BufferGeometry) {
    const pos = g.attributes.position;
    const xyz = new Float32Array(pos.count * 3),
      indices = new Uint32Array(pos.count);
    const seen = new Map<string, number>();
    let count = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const key = x + "," + y + "," + z;
      let index = seen.get(key);
      if (index === undefined) {
        index = count++;
        seen.set(key, index);
        xyz[index * 3] = x;
        xyz[index * 3 + 1] = y;
        xyz[index * 3 + 2] = z;
      }
      indices[i] = index;
    }
    const result = { xyz: xyz.slice(0, count * 3), indices };
    compact.set(g, result);
    return result;
  }
  const bone = new T.Matrix4();
  const frustum = new T.Frustum();
  let joints = new Float32Array(0);
  let doubleSided = false;
  // Bake a single local-space matrix for each joint, rather than forming
  // the same matrix again for every vertex influenced by that joint.
  function skin(mesh: T.SkinnedMesh) {
    const { bones, boneInverses } = mesh.skeleton;
    if (joints.length < bones.length * 16)
      joints = new Float32Array(bones.length * 16);
    for (let j = 0; j < bones.length; j++) {
      bone
        .multiplyMatrices(mesh.bindMatrixInverse, bones[j].matrixWorld)
        .multiply(boneInverses[j])
        .multiply(mesh.bindMatrix)
        .toArray(joints, j * 16);
    }
  }
  let vertices = new Float32Array(4096);
  let outside = new Uint8Array(4096);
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
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (doubleSided ? Math.abs(area) < 0.005 : area >= -0.005) return;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      x1 = Math.min(w - 1, Math.max(ax, bx, cx));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      y1 = Math.min(h - 1, Math.max(ay, by, cy));
    if (x0 > x1 || y0 > y1) return;

    const du = (by - cy) / area,
      dv = (cy - ay) / area;
    const dz = du * (az - cz) + dv * (bz - cz);
    // Clip wide triangles to the covered span of each scanline. A road
    // crossing the camera plane can otherwise scan the full screen repeatedly.
    const wide = x1 - x0 > 8;
    for (let y = y0; y <= y1; y++) {
      let start = x0,
        end = x1;
      const span = wide && y !== ay && y !== by && y !== cy;
      if (span) {
        const ab = ay === by ? ax : ax + (bx - ax) * ((y - ay) / (by - ay));
        const bc = by === cy ? bx : bx + (cx - bx) * ((y - by) / (cy - by));
        const ca = cy === ay ? cx : cx + (ax - cx) * ((y - cy) / (ay - cy));
        const first = y >= ay === y >= by ? ca : ab;
        const second = y >= by === y >= cy ? ca : bc;
        start = Math.max(start, Math.ceil(Math.min(first, second) - 0.00001));
        end = Math.min(end, Math.max(first, second) + 0.00001);
      }
      let u = du * (start - cx) + ((cx - bx) * (y - cy)) / area,
        v = dv * (start - cx) + ((ax - cx) * (y - cy)) / area;
      let z = cz + u * (az - cz) + v * (bz - cz);
      if (span) {
        // Edge intersections already clipped this interval on both sides.
        for (
          let i = y * w + start, limit = y * w + end;
          i <= limit;
          i++, z += dz
        ) {
          if (z > depth[i]) {
            pixels[i] = rgb;
            depth[i] = z;
          }
        }
        continue;
      }
      for (
        let x = start, i = y * w + x;
        x <= end;
        x++, i++, u += du, v += dv, z += dz
      ) {
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        if (z > depth[i]) {
          pixels[i] = rgb;
          depth[i] = z;
        }
      }
    }
  }
  function draw(mesh: T.Mesh, prepareOnly = false) {
    const g = mesh.geometry,
      pos = g.attributes.position,
      colors = g.attributes.color,
      normals = g.attributes.normal;
    if (!pos || !colors) return;
    const mat = mesh.material as T.MeshStandardMaterial;
    if (!prepareOnly && mat.opacity < 0.5) return;
    if (vertices.length < pos.count * 3)
      vertices = new Float32Array(pos.count * 3);
    if (outside.length < pos.count) outside = new Uint8Array(pos.count);
    const e = matrix.elements;
    doubleSided = mat.side === T.DoubleSide;
    const packed =
      !g.index && !g.attributes.skinWeight
        ? (compact.get(g) ?? indexPositions(g))
        : null;
    const idx = packed?.indices ?? g.index?.array,
      length = idx?.length ?? pos.count;
    let rgb = paint.get(g);
    if (!rgb) {
      // The fallback uses flat vertex colours and local normals. Both are
      // immutable, even on animated meshes, so pack each face only once.
      rgb = new Uint32Array(length / 3);
      for (let i = 0; i < length; i += 3) {
        const a = g.index ? g.index.array[i] : i;
        // The unlit Red Sea walls have authored colors but no vertex normals.
        const light = normals
          ? 0.73 + 0.21 * normals.getY(a) + 0.12 * normals.getX(a)
          : 1;
        color
          .fromBufferAttribute(colors, a)
          .multiplyScalar(light * (mat.map ? 0.67 : 1))
          .convertLinearToSRGB();
        rgb[i / 3] =
          0xff000000 |
          ((color.b * 255) << 16) |
          ((color.g * 255) << 8) |
          (color.r * 255);
      }
      paint.set(g, rgb);
    }
    if (prepareOnly) return;
    const points = packed?.xyz ?? pos.array;
    const weights = g.attributes.skinWeight?.array,
      indices = g.attributes.skinIndex?.array;
    if (mesh instanceof T.SkinnedMesh) skin(mesh);
    let visible = false;
    for (let i = 0, k = 0; k < points.length; i++, k += 3) {
      let x = points[k],
        y = points[k + 1],
        z = points[k + 2];
      if (weights && indices) {
        const u = x,
          v = y,
          t = z;
        x = y = z = 0;
        for (let j = i * 4; j < i * 4 + 4; j++) {
          const weight = weights[j];
          if (!weight) continue;
          const off = indices[j] * 16;
          x +=
            weight *
            (joints[off] * u +
              joints[off + 4] * v +
              joints[off + 8] * t +
              joints[off + 12]);
          y +=
            weight *
            (joints[off + 1] * u +
              joints[off + 5] * v +
              joints[off + 9] * t +
              joints[off + 13]);
          z +=
            weight *
            (joints[off + 2] * u +
              joints[off + 6] * v +
              joints[off + 10] * t +
              joints[off + 14]);
        }
      }
      const den = e[3] * x + e[7] * y + e[11] * z + e[15];
      const inv = 1 / Math.max(0.08, den);
      vertices[k] =
        (1 + (e[0] * x + e[4] * y + e[8] * z + e[12]) * inv) * w * 0.5;
      vertices[k + 1] =
        (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * inv) * h * 0.5;
      vertices[k + 2] = den <= 0 ? 0 : inv;
      // Skip entire triangles outside a shared screen edge before rasterization.
      outside[i] =
        (vertices[k] < 0 ? 1 : vertices[k] >= w ? 2 : 0) |
        (vertices[k + 1] < 0 ? 4 : vertices[k + 1] >= h ? 8 : 0) |
        (den <= 0 ? 16 : 0);
      if (den > 0 && den < 54) visible = true;
    }
    if (!visible) return;
    for (let i = 0; i < length; i += 3) {
      const a = idx ? idx[i] * 3 : i * 3,
        b = idx ? idx[i + 1] * 3 : a + 3,
        c = idx ? idx[i + 2] * 3 : a + 6;
      if (outside[a / 3] & outside[b / 3] & outside[c / 3]) continue;
      triangle(a, b, c, rgb[i / 3]);
    }
  }
  const combined = new T.Matrix4();
  function visit(obj: T.Object3D) {
    if (!(obj instanceof T.Mesh)) return;
    if (obj instanceof T.InstancedMesh) {
      if (!obj.count || !obj.geometry.attributes.color) return;
      combined.multiplyMatrices(view, obj.matrixWorld);
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instance);
        matrix.multiplyMatrices(combined, instance);
        draw(obj);
      }
    } else {
      if (obj.frustumCulled && !frustum.intersectsObject(obj)) return;
      matrix.multiplyMatrices(view, obj.matrixWorld);
      draw(obj);
    }
  }
  return {
    domElement: canvas,
    software: true,
    extensions: { has: () => false },
    setPixelRatio() {},
    // Lower only the 3D buffer, keeping touch coordinates and HUD at CSS size.
    // Use separate thresholds to avoid cycling between sizes on borderline devices.
    adaptFrameTime(seconds: number, width: number, height: number) {
      fastSamples = seconds < 0.0175 ? fastSamples + 1 : 0;
      const next =
        seconds > 0.035
          ? 270
          : seconds > 0.021
            ? Math.min(340, longestSide)
            : fastSamples >= 8
              ? Math.min(450, longestSide + 60)
              : longestSide;
      if (next !== longestSide) fastSamples = 0;
      if (next === longestSide) return;
      longestSide = next;
      this.setSize(width, height);
    },
    setSize(width: number, height: number) {
      const scale = Math.min(1, longestSide / Math.max(1, width, height));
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
    compile(scene: T.Scene) {
      // Build palettes, position indices and scratch buffer capacity before
      // the first frame, including hidden biomes and the selected chaser.
      scene.traverse((obj) => {
        if (!(obj instanceof T.Mesh)) return;
        draw(obj, true);
        if (
          obj instanceof T.SkinnedMesh &&
          joints.length < obj.skeleton.bones.length * 16
        )
          joints = new Float32Array(obj.skeleton.bones.length * 16);
        if (obj.frustumCulled && !obj.geometry.boundingSphere)
          obj.geometry.computeBoundingSphere();
      });
    },
    render(scene: T.Scene, camera: T.Camera) {
      if (!w) return;
      pixels.fill(0);
      depth.fill(0);
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view);
      scene.traverseVisible(visit);
      ctx.putImageData(frame, 0, 0);
    },
  };
}
