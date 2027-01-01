import * as T from "three";
import { batch } from "./models";
import { halo } from "./atmosphere";
import type { IncomingTrial } from "./trial";
import { config as c } from "./config";

// One roller, one road marking and one shared glow for the entire course.
export function trialFx() {
  const root = new T.Group();
  const rewardText = "+" + c.trialPoints + " Overcame Trial!";
  const ink = new T.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const stone = batch(ink),
    markings = batch(ink.clone());
  const rock = new T.DodecahedronGeometry(0.5),
    ring = new T.TorusGeometry(0.34, 0.035, 4, 14);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.366,
      scale = 1 - 0.1 * Math.abs(i);
    stone.add(
      i % 2 ? "#cd3615" : "#571021",
      x,
      0,
      0,
      0.58,
      0.79 * scale,
      0.79 * scale,
      rock,
      i * 0.25,
    );
    stone.add(
      "#ff7016",
      x,
      0,
      0,
      scale,
      scale,
      scale,
      ring,
      0,
      Math.PI / 2 + 0.22 * Math.sin(i * 2),
    );
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 2 + i * 1.1;
      stone.add(
        "#ffcf49",
        x,
        0.34 * scale * Math.sin(angle),
        0.34 * scale * Math.cos(angle),
        0.27,
        0.16,
        0.16,
        rock,
        0.36,
      );
    }
  }
  // Arrowheads point toward the runner. Z spans [-1,0] after normalization.
  markings.add("#771321", 0, 0, -0.5, 1.86, 0.008, 1);
  for (const side of [-1, 1]) {
    markings.add("#ff531c", side * 0.91, 0.009, -0.5, 0.095, 0.012, 1);
    for (let i = 0; i < 7; i++)
      markings.add(
        "#ffb536",
        side * 0.36,
        0.018,
        -(i + 0.5) / 7,
        0.78,
        0.01,
        0.017,
        undefined,
        0,
        side * 0.056,
      );
  }
  const roller = stone.finish(),
    strip = markings.finish();
  const flare = new T.Mesh(new T.PlaneGeometry(3.4, 1.8), halo("#ff5709"));
  const front = batch(ink);
  for (let i = 0; i < 5; i++) {
    front.add(
      i % 2 ? "#71152a" : "#ab2520",
      0,
      i * 0.5 + 0.25,
      0,
      1.98,
      0.47,
      0.65,
    );
    front.add("#ff9a2b", 0, i * 0.5 + 0.25, 0.34, 1.88, 0.06, 0.04);
  }
  const barrier = front.finish();
  const gates = [barrier, barrier.clone(), barrier.clone()];
  root.add(strip, roller, flare, ...gates);
  root.visible = false;
  function update(trial: IncomingTrial, running: boolean, calm: boolean) {
    root.visible = running && trial.active;
    if (root.visible) {
      const z = trial.z;
      root.position.x = trial.lane * c.lane;
      for (let i = 0; i < 3; i++) {
        const gate = gates[i];
        gate.visible = trial.double && i !== trial.lane + 1;
        if (gate.visible)
          gate.position.set((i - 1 - trial.lane) * c.lane, 0, trial.gateZ);
      }
      roller.position.set(0, 0.39, z);
      roller.rotation.x = calm ? 0 : (z + c.trialSpeed * c.trialWarning) * 0.9;
      flare.position.set(0, 0.42, z + 0.16);
      const pulse = calm ? 1 : 1 + 0.44 * Math.cos(trial.remaining * 19);
      strip.position.y = 0.044;
      strip.scale.z = Math.max(0.15, -z);
      strip.material.color.setScalar(pulse);
      // The software path uses vertex colors, so pulse the width too.
      strip.scale.x = 0.9 + 0.09 * pulse;
      flare.material.opacity = 0.6 * pulse;
    }
    if (!running) return;
    const pill = document.getElementById("trial-alert");
    if (!pill) return;
    const text = trial.active ? trial.hint : trial.reward > 0 ? rewardText : "";
    if (pill.textContent !== text) {
      pill.textContent = text;
      pill.classList.toggle("overcome", trial.reward > 0);
    }
    const urgent = trial.active && trial.remaining <= 0.36;
    pill.classList.toggle("urgent", urgent);
  }
  return { root, update };
}
