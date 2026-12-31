export type Track = { file: string; title: string };
declare const __PLAYLIST__: Track[];
const fadeSeconds = 3;
const backup = { file: "./audio/gospel.mp3", title: "Gospel instrumental" };

// A short original syncopated organ, bass and percussion loop. Generated only
// if the audio files cannot be played, using the same streaming path as MP3s.
function groove() {
  const rate = 16000,
    beat = rate / 2,
    samples = 16 * beat;
  const bytes = new ArrayBuffer(44 + 2 * samples),
    view = new DataView(bytes);
  for (const [at, label] of [
    [0, "RIFF"],
    [8, "WAVEfmt "],
    [36, "data"],
  ] as const)
    for (let i = 0; i < label.length; i++)
      view.setUint8(at + i, label.charCodeAt(i));
  for (const [at, n] of [
    [4, bytes.byteLength - 8],
    [16, 16],
    [24, rate],
    [28, 2 * rate],
    [40, 2 * samples],
  ])
    view.setUint32(at, n, true);
  for (const [at, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(at, n, true);
  const chords = [
    [53, 57, 60, 64],
    [58, 62, 65, 69],
    [55, 58, 62, 65],
    [48, 55, 58, 64],
  ];
  function note(step: number, key: number, volume: number, length: number) {
    const start = step * beat,
      speed = (2 * Math.PI * 440 * 2 ** ((key - 69) / 12)) / rate;
    for (let i = 0; i < length * beat; i++) {
      const at = 44 + 2 * (start + i),
        t = i / (length * beat);
      const tone = Math.sin(i * speed) + 0.25 * Math.sin(2 * i * speed);
      view.setInt16(
        at,
        view.getInt16(at, true) +
          volume * tone * Math.min(1, i / 96) * (1 - t) ** 2,
        true,
      );
    }
  }
  for (let b = 0; b < 16; b++) {
    const chord = chords[Math.floor(b / 4)];
    note(b, chord[0] - 12 + (b % 4 === 3 ? 7 : 0), 6500, 0.89);
    for (const key of chord)
      note(b + (b % 2 ? 0.5 : 0), key + 12, 2200, b % 2 ? 0.46 : 0.78);
    for (let i = 0; i < 1800; i++) {
      const at = 44 + 2 * (b * beat + i),
        p = i / 1800;
      const hit =
        b % 2 ? Math.random() - 0.5 : Math.sin(i * (0.052 - 0.016 * p));
      view.setInt16(
        at,
        view.getInt16(at, true) + hit * 6800 * (1 - p) ** 3,
        true,
      );
    }
  }
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

function channel(ctx: AudioContext, bus: GainNode) {
  const audio = new Audio(),
    gain = ctx.createGain();
  audio.crossOrigin = "anonymous";
  audio.loop = true;
  audio.preload = "none";
  gain.gain.value = 0;
  ctx.createMediaElementSource(audio).connect(gain).connect(bus);
  return { audio, gain, track: null as Track | null };
}
type Channel = ReturnType<typeof channel>;
export class Playlist {
  private active: Channel;
  private spare: Channel;
  private waiting = false;
  private enabled = false;
  private timer?: number;
  private failed = new Set<string>();
  private queue: Track[] = [];
  private fallback?: Track;
  private deadline = 0;
  private played = 0;
  private lastTime = 0;
  private fade = 0;
  private pendingSkip = false;
  constructor(
    private ctx: AudioContext,
    bus: GainNode,
    private announce: (title: string) => void,
  ) {
    this.active = channel(ctx, bus);
    this.spare = channel(ctx, bus);
    for (const slot of [this.active, this.spare]) {
      slot.audio.onplaying = () => {
        if (!this.enabled || !this.waiting || slot !== this.spare) return;
        this.waiting = false;
        const old = this.active;
        this.active = slot;
        this.spare = old;
        this.played = 0;
        this.deadline = 45 + Math.random() * 30;
        this.lastTime = ctx.currentTime;
        this.fade = old.track ? fadeSeconds : 0;
        this.ramp();
        this.announce(slot.track!.title);
      };
      slot.audio.onerror = () => {
        if (!slot.track) return;
        this.failed.add(slot.track.file);
        slot.track = null;
        if (slot === this.spare) this.waiting = false;
        if (!this.waiting && !this.fade && this.enabled) this.next();
      };
    }
  }
  private draw() {
    if (!this.queue.length) {
      this.queue = __PLAYLIST__.filter((t) => !this.failed.has(t.file));
      for (let i = this.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
      }
      if (
        this.queue.length > 1 &&
        this.queue[0].file === this.active.track?.file
      )
        this.queue.push(this.queue.shift()!);
    }
    if (this.queue.length) return this.queue.shift()!;
    if (!this.failed.has(backup.file)) return backup;
    return (this.fallback ??= {
      file: groove(),
      title: "Sunrise · Synth groove",
    });
  }
  get needsGesture() {
    return (
      this.enabled &&
      ((!!this.active.track && this.active.audio.paused) ||
        ((this.waiting || this.fade > 0) && this.spare.audio.paused))
    );
  }
  private play(slot: Channel) {
    try {
      if (slot.track && slot.audio.paused)
        void slot.audio.play().catch(() => {
          /* Retry on the next gesture. */
        });
    } catch {
      /* Older WebViews may throw synchronously on play(). */
    }
  }
  next() {
    if (this.fade || (this.waiting && this.enabled)) {
      this.pendingSkip = true;
      return;
    }
    const track = this.draw();
    if (this.failed.has(track.file) || track.file === this.active.track?.file)
      return;
    this.waiting = true;
    this.spare.track = track;
    this.spare.audio.src = track.file;
    if (this.enabled) this.play(this.spare);
    else this.announce(track.title);
  }
  private ramp() {
    const now = this.ctx.currentTime;
    for (const slot of [this.active, this.spare]) {
      const param = slot.gain.gain;
      const target = slot === this.active ? 1 : 0;
      try {
        param.cancelScheduledValues(now);
        param.setValueAtTime(
          target + ((1 - 2 * target) * this.fade) / fadeSeconds,
          now,
        );
        if (this.fade && this.enabled)
          param.linearRampToValueAtTime(target, now + this.fade);
      } catch {
        // When automation is unavailable, leave only the active deck audible.
        try {
          param.value = target;
        } catch {}
      }
    }
  }
  private tick = () => {
    try {
      this.advance();
    } catch {
      /* A media error must not interrupt gameplay. */
    }
  };
  private advance() {
    const now = this.ctx.currentTime,
      elapsed = now - this.lastTime;
    this.lastTime = now;
    if (!this.active.audio.paused && this.active.audio.readyState >= 2)
      this.played += elapsed;
    if (this.fade) {
      this.fade = Math.max(0, this.fade - elapsed);
      if (this.fade) return;
      this.spare.audio.pause();
      this.spare.track = null;
    }
    if (this.waiting) return;
    const duration = this.active.audio.duration;
    const limit =
      duration >= 45 && import.meta.env.VITE_COMPACT_EXPORT !== "true"
        ? Math.min(this.deadline, Math.max(45, duration / 2))
        : this.deadline;
    if (this.pendingSkip || this.played >= limit || !this.active.track) {
      this.pendingSkip = false;
      this.played = 0;
      this.next();
    }
  }
  sync(enabled: boolean) {
    if (!enabled) {
      if (!this.enabled) return;
      this.tick();
      this.enabled = false;
      window.clearInterval(this.timer);
      this.active.audio.pause();
      this.spare.audio.pause();
      this.ramp();
      return;
    }
    if (!this.enabled) {
      this.enabled = true;
      this.lastTime = this.ctx.currentTime;
      this.timer = window.setInterval(this.tick, 150);
      this.ramp();
    }
    if (!this.active.track && !this.waiting) this.next();
    this.play(this.active);
    if (this.fade || this.waiting) this.play(this.spare);
  }
}
