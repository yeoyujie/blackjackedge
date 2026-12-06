/**
 * Plays table sounds in the browser. Card and chip sounds are CC0 recordings (Kenney's Casino Audio,
 * in public/sounds); win, lose and push chimes are synthesized so they can follow the theme.
 */
import type { Cue, SoundId } from "./cues";

type Clip = "deal-1" | "deal-2" | "deal-3" | "flip" | "bet-1" | "bet-2" | "pay-1" | "pay-2" | "pay-big";
const CLIPS: Clip[] = ["deal-1", "deal-2", "deal-3", "flip", "bet-1", "bet-2", "pay-1", "pay-2", "pay-big"];

/** Which recordings each sound picks from (at random, so repeats don't sound mechanical), and how loud. */
const RECORDED: Partial<Record<SoundId, { clips: Clip[]; gain: number }>> = {
  card: { clips: ["deal-1", "deal-2", "deal-3"], gain: 0.55 },
  flip: { clips: ["flip"], gain: 0.55 },
  chips: { clips: ["bet-1", "bet-2"], gain: 0.5 },
  payout: { clips: ["pay-1", "pay-2"], gain: 0.55 },
  "payout-big": { clips: ["pay-big"], gain: 0.6 },
};

type Theme = "studio" | "classic" | "orbit";

/** One synthesized note: a frequency, when it starts (s) and how long it rings (s). */
interface Note {
  f: number;
  t: number;
  d: number;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Melodies are shared across themes; the theme changes the instrument. */
const MELODY: Record<"win" | "blackjack" | "lose" | "push", Note[]> = {
  win: [
    { f: hz(76), t: 0, d: 0.35 }, // E5
    { f: hz(83), t: 0.09, d: 0.5 }, // B5
  ],
  blackjack: [
    { f: hz(79), t: 0, d: 0.4 }, // G5
    { f: hz(83), t: 0.08, d: 0.4 }, // B5
    { f: hz(86), t: 0.16, d: 0.45 }, // D6
    { f: hz(91), t: 0.24, d: 0.8 }, // G6
  ],
  lose: [
    { f: hz(57), t: 0, d: 0.3 }, // A3
    { f: hz(52), t: 0.12, d: 0.45 }, // E3
  ],
  push: [{ f: hz(74), t: 0, d: 0.12 }], // D5, short
};

const LEVEL: Record<keyof typeof MELODY, number> = { win: 0.16, blackjack: 0.15, lose: 0.18, push: 0.1 };

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private echo: AudioNode | null = null;
  private buffers = new Map<Clip, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private volume = 0.7;
  private muted = false;

  /** Fetches and decodes the recordings ahead of time; no user gesture is needed for this part. */
  preload() {
    if (this.loading || typeof window === "undefined") return;
    const decoder = new OfflineAudioContext(1, 1, 44100);
    this.loading = Promise.all(
      CLIPS.map((c) =>
        fetch(`/sounds/${c}.mp3`)
          .then((r) => r.arrayBuffer())
          .then((b) => decoder.decodeAudioData(b))
          .then((buf) => void this.buffers.set(c, buf))
          .catch(() => undefined),
      ),
    ).then(() => undefined);
  }

  /** Browsers only start audio after a click or key press; call this from one. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.applyLevel();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setLevel(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    this.applyLevel();
  }

  private applyLevel() {
    if (!this.ctx || !this.master) return;
    const v = this.muted ? 0 : this.volume ** 2; // perceived loudness is closer to the square
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
  }

  play(cues: Cue[]) {
    const ctx = this.ctx;
    // A context that is still starting (the very first key press) holds its clock, so cues queued now play once it runs.
    if (!ctx || !this.master || this.muted || this.volume === 0 || ctx.state === "closed" || document.hidden) return;
    const theme = (document.documentElement.dataset.theme as Theme) ?? "studio";
    const now = ctx.currentTime + 0.01;
    for (const c of cues) {
      const when = now + c.at / 1000;
      const rec = RECORDED[c.sound];
      if (rec) this.sample(rec.clips[Math.floor(Math.random() * rec.clips.length)], when, rec.gain);
      else this.chime(c.sound as keyof typeof MELODY, when, theme);
    }
  }

  private sample(clip: Clip, when: number, gain: number) {
    const buf = this.buffers.get(clip);
    if (!buf || !this.ctx || !this.master) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = this.ctx.createGain();
    g.gain.value = gain * (0.85 + Math.random() * 0.15);
    src.connect(g).connect(this.master);
    src.start(when);
  }

  private chime(kind: keyof typeof MELODY, when: number, theme: Theme) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = LEVEL[kind];
    out.connect(this.master!);
    if (theme === "orbit") out.connect(this.orbitEcho());
    for (const n of MELODY[kind]) {
      const start = when + n.t;
      if (theme === "classic") this.bell(n, start, out);
      else if (theme === "orbit") this.pad(n, start, out);
      else this.soft(n, start, out);
    }
  }

  /** Studio: a clean sine with a quick attack, like a modern notification. */
  private soft(n: Note, start: number, out: AudioNode) {
    this.voice("sine", n.f, start, n.d, 0.005, out, 1);
    this.voice("sine", n.f * 2, start, n.d * 0.5, 0.005, out, 0.12);
  }

  /** Classic: a struck bell, built from inharmonic partials that die away at different speeds. */
  private bell(n: Note, start: number, out: AudioNode) {
    const f = n.f / 2;
    this.voice("sine", f, start, n.d * 2.2, 0.002, out, 1);
    this.voice("sine", f * 2.76, start, n.d * 1.2, 0.002, out, 0.35);
    this.voice("sine", f * 5.4, start, n.d * 0.6, 0.002, out, 0.15);
  }

  /** Orbit: two detuned soft triangles with a slow swell, sent into an echo. */
  private pad(n: Note, start: number, out: AudioNode) {
    this.voice("triangle", n.f * 0.997, start, n.d * 1.4, 0.03, out, 0.7);
    this.voice("triangle", n.f * 1.003, start, n.d * 1.4, 0.03, out, 0.7);
  }

  private voice(type: OscillatorType, f: number, start: number, dur: number, attack: number, out: AudioNode, level: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(level, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + attack + dur);
    osc.connect(env).connect(out);
    osc.start(start);
    osc.stop(start + attack + dur + 0.05);
  }

  /** A soft feedback delay, built once and shared by every Orbit chime. */
  private orbitEcho() {
    if (this.echo) return this.echo;
    const ctx = this.ctx!;
    const input = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.17;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2400;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    input.connect(delay).connect(tone).connect(feedback).connect(delay);
    tone.connect(wet).connect(this.master!);
    this.echo = input;
    return input;
  }
}

export const sound = new SoundEngine();
