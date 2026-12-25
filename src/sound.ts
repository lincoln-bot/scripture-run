import type { Phase } from "./session";
declare const __OVERRIDES__: string[];
const lines = ["Lord, help me!", "Jesus!"];
export function setting(key: string) {
  try {
    return localStorage.getItem("covenant." + key) === "1";
  } catch {
    return false;
  }
}
export function remember(key: string, on: boolean) {
  try {
    localStorage.setItem("covenant." + key, on ? "1" : "0");
  } catch {}
}

class AudioEngine {
  muted = setting("mute");
  short = setting("short");
  private ctx?: AudioContext;
  private stream?: HTMLAudioElement;
  private master?: GainNode;
  private music?: GainNode;
  private playing = true;
  private offset = 0;
  private startedAt = 0;
  private loop?: AudioBufferSourceNode;
  private voice?: AudioBufferSourceNode;
  private clips = new Map<string, AudioBuffer>();
  private async load(file: string) {
    const context = this.ctx!;
    try {
      const response = await fetch("/audio/" + file);
      if (!response.ok) return;
      const buffer = await context.decodeAudioData(
        await response.arrayBuffer(),
      );
      this.clips.set(file, buffer);
    } catch {
      /* A missing or undecodable override falls back to the built-in sound. */
    }
  }
  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.master.gain.value = this.muted ? 0 : 1;
      this.music = ctx.createGain();
      this.music.connect(this.master);
      this.music.gain.value = 0.34;
      for (const file of __OVERRIDES__)
        if (file !== "music.mp3") void this.load(file);
      if (/Android/i.test(navigator.userAgent)) {
        // Stream long tracks instead of retaining a full stereo PCM buffer.
        const player = (this.stream = new Audio(
          __OVERRIDES__.includes("music.mp3")
            ? "/audio/music.mp3"
            : "/audio/gospel.mp3",
        ));
        player.loop = true;
        ctx.createMediaElementSource(player).connect(this.music);
        player.addEventListener(
          "error",
          () => {
            if (this.stream === player) {
              this.stream = undefined;
              void this.loadMusic();
            }
          },
          { once: true },
        );
        this.sync();
      } else void this.loadMusic();
    }
    if (this.stream?.paused) this.sync();
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  }
  private async loadMusic() {
    if (__OVERRIDES__.includes("music.mp3")) await this.load("music.mp3");
    if (!this.clips.has("music.mp3")) await this.load("gospel.mp3");
    this.sync();
  }
  private sync() {
    if (this.stream) {
      if (!this.playing || this.muted || document.hidden) this.stream.pause();
      else if (this.stream.paused) void this.stream.play().catch(() => {});
      return;
    }
    const ctx = this.ctx,
      buffer = this.clips.get("music.mp3") ?? this.clips.get("gospel.mp3");
    if (!ctx || !buffer) return;
    if (!this.playing || this.muted || document.hidden) {
      if (!this.loop) return;
      this.offset =
        (this.offset + ctx.currentTime - this.startedAt) % buffer.duration;
      this.loop.stop();
      this.loop.disconnect();
      this.loop = undefined;
    } else if (!this.loop) {
      const source = (this.loop = ctx.createBufferSource());
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.music!);
      this.startedAt = ctx.currentTime;
      source.start(this.startedAt, this.offset);
    }
  }
  visibilityChanged() {
    this.sync();
  }
  state(phase: Phase, paused: boolean) {
    this.playing =
      !paused &&
      ["menu", "running", "stumbling", "quiz", "countdown"].includes(phase);
    if (paused || phase === "menu") this.silenceVoice();
    if (this.ctx && this.music)
      this.music.gain.setTargetAtTime(
        phase === "running" || phase === "menu" ? 0.34 : 0.075,
        this.ctx.currentTime,
        0.09,
      );
    this.sync();
  }
  mute() {
    this.muted = !this.muted;
    remember("mute", this.muted);
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    if (this.muted) this.silenceVoice();
    this.sync();
  }
  private silenceVoice() {
    this.voice?.stop();
    this.voice = undefined;
    window.speechSynthesis?.cancel();
  }
  say() {
    if (this.muted) return;
    this.silenceVoice();
    const buffer = this.clips.get(
      this.short ? "jesus.mp3" : "lord-help-me.mp3",
    );
    if (buffer && this.ctx) {
      const voice = (this.voice = this.ctx.createBufferSource());
      voice.buffer = buffer;
      voice.connect(this.master!);
      voice.start();
    } else if (window.speechSynthesis) {
      const utterance = new SpeechSynthesisUtterance(lines[Number(this.short)]);
      utterance.lang = "en-US";
      utterance.rate = 1.17;
      utterance.pitch = 1.05;
      window.speechSynthesis.speak(utterance);
    }
  }
  effect(
    name:
      | "turn"
      | "coin"
      | "slide"
      | "jump"
      | "trip"
      | "wrong"
      | "correct"
      | "caught",
  ) {
    const ctx = this.ctx;
    if (this.muted) return;
    if (name === "trip") this.say();
    if (!ctx) return;
    const tone = (
      start: number,
      end: number,
      duration: number,
      vol: number,
      delay = 0,
      type: OscillatorType = "sine",
    ) => {
      const oscillator = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = ctx.currentTime + delay;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(start, t);
      oscillator.frequency.exponentialRampToValueAtTime(end, t + duration);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      oscillator.connect(gain);
      gain.connect(this.master!);
      oscillator.start(t);
      oscillator.stop(t + duration);
    };
    switch (name) {
      case "turn":
        break;
      case "coin":
        tone(1130, 1190, 0.14, 0.13);
        tone(1760, 1780, 0.22, 0.1, 0.048);
        break;
      case "jump":
        tone(275, 998, 0.34, 0.16, 0, "triangle");
        break;
      case "correct":
        tone(640, 1280, 0.45, 0.16);
        tone(1280, 1920, 0.4, 0.09, 0.14);
        break;
      case "wrong":
        tone(320, 82, 0.45, 0.19, 0, "triangle");
        break;
      case "slide":
        tone(240, 55, 0.32, 0.08, 0, "triangle");
        break;
      default:
        tone(157, 32, 0.45, 0.45);
        tone(83, 42, 0.29, 0.15, 0.068, "triangle");
    }
    if (["trip", "caught", "slide", "turn"].includes(name)) {
      const slide = name === "slide",
        whoosh = name === "turn",
        length = whoosh ? 0.155 : slide ? 0.34 : 0.2;
      const b = ctx.createBuffer(
          1,
          Math.round(length * ctx.sampleRate),
          ctx.sampleRate,
        ),
        samples = b.getChannelData(0);
      for (let i = 0; i < samples.length; i++)
        samples[i] =
          (Math.random() * 2 - 1) *
          Math.pow(1 - i / samples.length, 2) *
          (whoosh
            ? 0.48 * Math.min(1, i / (b.length * 0.18))
            : slide
              ? 0.22
              : 0.65);
      const noise = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      noise.buffer = b;
      if (whoosh) filter.type = "bandpass";
      filter.frequency.setValueAtTime(
        whoosh ? 3400 : slide ? 3600 : 1700,
        ctx.currentTime,
      );
      filter.frequency.exponentialRampToValueAtTime(
        160,
        ctx.currentTime + length,
      );
      noise.connect(filter);
      filter.connect(this.master!);
      noise.start();
    }
  }
}
export const sound = new AudioEngine();
