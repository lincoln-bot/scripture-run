import { safeStorage } from "./utils/safeStorage";
import { OneShots } from "./utils/oneShots";
import { Playlist } from "./utils/soundManager";
import type { Phase } from "./session";
declare const __OVERRIDES__: string[];
const lines = ["Lord, help me!", "Jesus!"];
export function setting(key: string) {
  return safeStorage.getItem("covenant." + key) === "1";
}
export function remember(key: string, on: boolean) {
  safeStorage.setItem("covenant." + key, on ? "1" : "0");
}
function volume(key: string) {
  const raw = safeStorage.getItem("scripture." + key);
  const v = Number(raw);
  return raw !== null && Number.isFinite(v) && v >= 0 && v <= 1 ? v : 1;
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
    safeStorage.setItem("scripture." + channel, String(amount));
    this.updateLevels();
  }
  private updateLevels() {
    try {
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
    } catch {
      /* Audio is optional on restricted WebViews. */
    }
  }
  muted = setting("mute");
  short = setting("short");
  private ctx?: AudioContext;
  private playlist?: Playlist;
  private toastTimer?: number;
  private master?: GainNode;
  private music?: GainNode;
  private playing = true;
  private shots = new OneShots();
  private voice?: AudioBufferSourceNode;
  private voiceTimer = 0;
  private speaking = false;
  private slideNoise?: AudioBuffer;
  private impactNoise?: AudioBuffer;
  private noise(slide: boolean) {
    const ctx = this.ctx!;
    const length = slide ? 0.34 : 0.2;
    const b = ctx.createBuffer(
      1,
      Math.round(length * ctx.sampleRate),
      ctx.sampleRate,
    );
    const samples = b.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const decay = 1 - i / samples.length;
      samples[i] =
        (Math.random() * 2 - 1) * decay * decay * (slide ? 0.22 : 0.65);
    }
    return b;
  }
  private clips = new Map<string, AudioBuffer>();
  private async load(file: string) {
    const context = this.ctx!;
    try {
      const response = await fetch("./audio/" + file);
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
    try {
      if (this.away || !window.AudioContext) return;
      // A normal swipe must not revisit both streaming audio channels.
      if (this.ctx?.state === "running" && !this.playlist?.needsGesture) return;
      if (!this.ctx) {
        const ctx = (this.ctx = new AudioContext());
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);
        this.master.gain.value = this.muted || this.away ? 0 : 1;
        this.music = ctx.createGain();
        this.music.connect(this.master);
        this.music.gain.value = 0.34 * this.musicLevel * this.duck;
        this.effects = ctx.createGain();
        this.effects.gain.value = this.sfxLevel;
        this.effects.connect(this.master);
        // Build reusable noise samples after the unlocking input has returned.
        window.setTimeout(() => {
          try {
            this.slideNoise = this.noise(true);
            this.impactNoise = this.noise(false);
          } catch {}
        }, 0);
        for (const file of __OVERRIDES__) void this.load(file);
        this.playlist = new Playlist(ctx, this.music, (title) => {
          const toast = document.getElementById("song-toast");
          if (!toast) return;
          toast.textContent = "♫ " + title;
          toast.hidden = false;
          for (const animation of toast.getAnimations?.() ?? [])
            animation.currentTime = 0;
          window.clearTimeout(this.toastTimer);
          this.toastTimer = window.setTimeout(
            () => (toast.hidden = true),
            3000,
          );
        });
      }
      if (this.ctx.state === "suspended")
        void this.ctx.resume().catch(() => {});
      this.sync();
    } catch {
      /* Audio is optional on restricted WebViews. */
    }
  }
  nextTrack() {
    try {
      this.playlist?.next();
    } catch {
      /* Audio is optional on restricted WebViews. */
    }
  }
  private sync() {
    try {
      this.playlist?.sync(
        this.playing && !this.muted && !this.away && !document.hidden,
      );
    } catch {
      /* Audio is optional on restricted WebViews. */
    }
  }
  private away = document.hidden;
  background(away: boolean) {
    this.away = away;
    if (away) this.silenceVoice();
    if (this.master) this.master.gain.value = this.muted || away ? 0 : 1;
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
    try {
      if (this.master) this.master.gain.value = this.muted || this.away ? 0 : 1;
    } catch {}
    if (this.muted) this.silenceVoice();
    this.sync();
  }
  private silenceVoice() {
    clearTimeout(this.voiceTimer);
    try {
      this.voice?.stop();
    } catch {}
    this.voice = undefined;
    if (this.speaking) {
      this.speaking = false;
      try {
        window.speechSynthesis?.cancel();
      } catch {}
    }
  }
  say() {
    if (this.away || this.muted || !this.sfxLevel) return;
    this.silenceVoice();
    // Some Android WebViews load their TTS service on first access.
    // Let the stumble render first and cancel stale requests on pause/mute.
    this.voiceTimer = window.setTimeout(() => {
      if (
        this.away ||
        this.muted ||
        !this.sfxLevel ||
        document.hidden ||
        !this.playing
      )
        return;
      try {
        this.playVoice();
      } catch {
        this.speaking = false;
      }
    }, 32);
  }
  private playVoice() {
    const buffer = this.clips.get(
      this.short ? "jesus.mp3" : "lord-help-me.mp3",
    );
    if (buffer && this.ctx) {
      const voice = this.ctx.createBufferSource();
      voice.buffer = buffer;
      if (
        this.shots.play(voice, this.effects!, undefined, 0, undefined, () => {
          if (this.voice === voice) this.voice = undefined;
        })
      )
        this.voice = voice;
    } else if (window.speechSynthesis) {
      const utterance = new SpeechSynthesisUtterance(lines[Number(this.short)]);
      utterance.lang = "en-US";
      utterance.volume = this.sfxLevel;
      utterance.rate = 1.17;
      utterance.pitch = 1.05;
      this.speaking = true;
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
      | "dome"
      | "shatter",
    streak = 1,
  ) {
    try {
      const ctx = this.ctx;
      if (this.away || this.muted || !this.sfxLevel) return;
      if (name === "trip") this.say();
      if (ctx?.state !== "running" || this.shots.count >= this.shots.limit)
        return;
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
        this.shots.play(oscillator, this.effects!, gain, t, t + duration);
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
        case "dome":
          tone(392, 392, 0.73, 0.09, 0, "triangle");
          tone(493, 494, 0.69, 0.072, 0.055);
          tone(586, 587, 0.65, 0.063, 0.095);
          tone(782, 784, 0.62, 0.06, 0.15);
          tone(1174, 1175, 0.46, 0.025, 0.19);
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
      if (name === "trip" || name === "caught" || name === "slide") {
        const slide = name === "slide",
          length = slide ? 0.34 : 0.2;
        const b = slide ? this.slideNoise : this.impactNoise;
        if (!b) return;
        const noise = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter();
        noise.buffer = b;
        filter.frequency.setValueAtTime(slide ? 3600 : 1700, ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(
          160,
          ctx.currentTime + length,
        );
        this.shots.play(noise, this.effects!, filter);
      }
    } catch {
      /* Audio is optional on restricted WebViews. */
    }
  }
}
export const sound = new AudioEngine();
