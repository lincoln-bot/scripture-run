import { halo } from "./atmosphere";
import * as T from "three";
import { batch } from "./models";
import { parseChallenge } from "./lib/challenge";

export const rival = parseChallenge(location.search);

// A single merged, non-colliding marker. No extra lights or per-frame textures.
export function finishArch() {
  if (!rival) return null;
  const art = batch(
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  );
  const gold = "#ffb426",
    light = "#fff6a1",
    dark = "#924218";
  const ring = new T.TorusGeometry(3.52, 0.19, 6, 30, Math.PI);
  const trim = new T.TorusGeometry(3.52, 0.066, 5, 30, Math.PI);
  art.add(gold, 0, 2.35, 0, 1, 1, 1, ring);
  art.add(light, 0, 2.35, 0.18, 1, 1, 1, trim);
  for (const s of [-1, 1]) {
    const x = s * 3.52;
    art.add(gold, x, 1.17, 0, 0.36, 2.36, 0.4);
    art.add(light, x, 1.17, 0.22, 0.12, 2.36, 0.05);
    for (const y of [0.26, 2.25]) {
      art.add(dark, x, y, 0, 0.6, 0.44, 0.59);
      art.add(light, x, y, 0.02, 0.66, 0.14, 0.68);
    }
    for (let i = 1; i < 7; i++) {
      const angle = ((i * Math.PI) / 14) * s;
      art.add(
        gold,
        3.52 * Math.sin(angle),
        2.35 + 3.52 * Math.cos(angle),
        0.2,
        0.21,
        0.5,
        0.13,
        undefined,
        -angle,
      );
    }
  }
  art.add(dark, 0, 5.87, 0.23, 0.74, 0.74, 0.25, undefined, Math.PI / 4);
  art.add(light, 0, 5.87, 0.39, 0.53, 0.53, 0.13, undefined, Math.PI / 4);
  const mesh = art.finish(),
    anchor = new T.Vector3(),
    target = rival.target;
  // Reuse the torch texture and instance the crown and pillar glints.
  const shine = new T.InstancedMesh(
    new T.PlaneGeometry(2.7, 2.7),
    halo("#ffb227"),
    3,
  );
  const matrix = new T.Matrix4();
  shine.setMatrixAt(0, matrix.makeTranslation(0, 5.87, 0.58));
  for (const i of [1, 2])
    shine.setMatrixAt(
      i,
      matrix.makeTranslation(i === 1 ? -3.52 : 3.52, 2.25, 0.44),
    );
  mesh.add(shine);
  mesh.visible = false;
  return {
    mesh,
    update(distance: number, running: boolean, camera: T.PerspectiveCamera) {
      const gap = target - distance;
      mesh.visible = running && gap > -1.4 && gap < 46;
      if (!running || gap > 48 || gap < -3) return;
      mesh.position.z = -gap;
      const el = document.getElementById("rival-label");
      if (!el) return;
      el.hidden = gap < 1 || gap > 39;
      if (el.hidden) return;
      camera.updateMatrixWorld();
      anchor.set(0, 6.5, -gap).project(camera);
      el.style.transform =
        "translate(" +
        Math.round(((1 + anchor.x) * innerWidth) / 2) +
        "px," +
        Math.max(105, Math.round(((1 - anchor.y) * innerHeight) / 2)) +
        "px) translate(-50%,-100%)";
    },
  };
}
