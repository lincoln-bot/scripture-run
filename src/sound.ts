import { Playlist } from "./utils/soundManager";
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

function volume(key: string) {
  try {
    const raw = localStorage.getItem("scripture." + key);
    const v = Number(raw);
    if (raw !== null && Number.isFinite(v) && v >= 0 && v <= 1) return v;
  } catch {}
  return 1;
}
class AudioEngine {
  vibration = !setting("noVibration");
  musicLevel = volume("music");
  sfxLevel = volume("sfx");
  private effects?: GainNode;
  private duck = 1;
  setVolume(channel: "music" | "sfx", amount: number) {
    if (channel === "music") this.musicLevel = amount;
    else {
      this.sfxLevel = amount;
      if (!amount) this.silenceVoice();
    }
    try {
      localStorage.setItem("scripture." + channel, String(amount));
    } catch {}
    this.updateLevels();
  }
  private updateLevels() {
    if (!this.ctx) return;
    this.music?.gain.setTargetAtTime(
      0.34 * this.duck * this.musicLevel,
      this.ctx.currentTime,
      0.06,
    );
    this.effects?.gain.setTargetAtTime(
      this.sfxLevel,
      this.ctx.currentTime,
      0.02,
    );
  }
  muted = setting("mute");
  short = setting("short");
  private ctx?: AudioContext;
  private playlist?: Playlist;
  private toastTimer?: number;
  private master?: GainNode;
  private music?: GainNode;
  private playing = true;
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
      this.music.gain.value = 0.34 * this.musicLevel * this.duck;
      this.effects = ctx.createGain();
      this.effects.gain.value = this.sfxLevel;
      this.effects.connect(this.master);
      for (const file of __OVERRIDES__) void this.load(file);
      this.playlist = new Playlist(ctx, this.music, (title) => {
        const toast = document.getElementById("song-toast");
        if (!toast) return;
        toast.textContent = "♫ " + title;
        toast.hidden = false;
        for (const animation of toast.getAnimations?.() ?? [])
          animation.currentTime = 0;
        window.clearTimeout(this.toastTimer);
        this.toastTimer = window.setTimeout(() => (toast.hidden = true), 3000);
      });
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    this.sync();
  }
  nextTrack() {
    this.playlist?.next();
  }
  private sync() {
    this.playlist?.sync(this.playing && !this.muted && !document.hidden);
  }
  visibilityChanged() {
    this.sync();
  }
  state(phase: Phase, paused: boolean) {
    this.playing =
      !paused &&
      ["menu", "running", "stumbling", "quiz", "countdown"].includes(phase);
    if (paused || phase === "menu") this.silenceVoice();
    this.duck = phase === "quiz" || phase === "stumbling" ? 0.2 : 1;
    this.updateLevels();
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
    if (this.muted || !this.sfxLevel) return;
    this.silenceVoice();
    const buffer = this.clips.get(
      this.short ? "jesus.mp3" : "lord-help-me.mp3",
    );
    if (buffer && this.ctx) {
      const voice = (this.voice = this.ctx.createBufferSource());
      voice.buffer = buffer;
      voice.connect(this.effects!);
      voice.start();
    } else if (window.speechSynthesis) {
      const utterance = new SpeechSynthesisUtterance(lines[Number(this.short)]);
      utterance.lang = "en-US";
      utterance.volume = this.sfxLevel;
      utterance.rate = 1.17;
      utterance.pitch = 1.05;
      window.speechSynthesis.speak(utterance);
    }
  }
  effect(
    name:
      | "coin"
      | "slide"
      | "jump"
      | "trip"
      | "wrong"
      | "correct"
      | "caught"
      | "power"
      | "shatter",
    streak = 1,
  ) {
    const ctx = this.ctx;
    if (this.muted || !this.sfxLevel) return;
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
      gain.connect(this.effects!);
      oscillator.start(t);
      oscillator.stop(t + duration);
    };
    switch (name) {
      case "coin": {
        const pitch = 2 ** (Math.min(24, Math.max(0, streak - 1)) / 48);
        tone(1020 * pitch, 1080 * pitch, 0.115, 0.095);
        tone(1530 * pitch, 1620 * pitch, 0.18, 0.052, 0.038);
        break;
      }
      case "power":
        tone(510, 1020, 0.27, 0.12);
        tone(765, 1530, 0.33, 0.085, 0.065);
        break;
      case "shatter":
        tone(1540, 510, 0.19, 0.14, 0, "triangle");
        tone(2010, 890, 0.26, 0.08, 0.035);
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
    if (["trip", "caught", "slide"].includes(name)) {
      const slide = name === "slide",
        length = slide ? 0.34 : 0.2;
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
          (slide ? 0.22 : 0.65);
      const noise = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      noise.buffer = b;
      filter.frequency.setValueAtTime(slide ? 3600 : 1700, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(
        160,
        ctx.currentTime + length,
      );
      noise.connect(filter);
      filter.connect(this.effects!);
      noise.start();
    }
  }
}
export const sound = new AudioEngine();
