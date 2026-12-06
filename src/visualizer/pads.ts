import type { AudioSignals } from "./types";

const PAD_COUNT = 16;
// Perceptual 64-band partition across 4 rows (bottom bass -> top treble) x 4 columns.
const BAND_RANGES: readonly (readonly [number, number])[] = [
  [0, 2], [2, 4], [4, 6], [6, 8],
  [8, 11], [11, 14], [14, 17], [17, 20],
  [20, 24], [24, 28], [28, 32], [32, 36],
  [36, 43], [43, 50], [50, 57], [57, 64],
];
const ROW_GAIN = [1.08, 1.15, 1.24, 1.38] as const;
const ROW_DECAY = [0.44, 0.38, 0.34, 0.28] as const;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Allocation-free 4x4 tactile MIDI pad physics driven by live audio signals. */
export class PadControllerState {
  readonly glow = new Float32Array(PAD_COUNT);
  readonly press = new Float32Array(PAD_COUNT);
  readonly flash = new Float32Array(PAD_COUNT);
  private baseline = new Float32Array(PAD_COUNT);
  private cooldown = new Float32Array(PAD_COUNT);
  private prevTransient = 0;
  private beatCursor = 0;

  reset() {
    this.glow.fill(0);
    this.press.fill(0);
    this.flash.fill(0);
    this.baseline.fill(0);
    this.cooldown.fill(0);
    this.prevTransient = 0;
    this.beatCursor = 0;
  }

  step(dt: number, signals: AudioSignals, intensity: number, reduced: boolean) {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    const scale = Number.isFinite(intensity) ? Math.max(0.25, Math.min(2, intensity)) : 1;

    if (!signals.live) {
      const glowDecay = Math.exp(-safeDt / 0.26);
      const pressDecay = Math.exp(-safeDt / 0.14);
      const flashDecay = Math.exp(-safeDt / 0.1);
      const baseDecay = Math.exp(-safeDt / 0.35);
      for (let i = 0; i < PAD_COUNT; i++) {
        this.glow[i] *= glowDecay;
        this.press[i] *= pressDecay;
        this.flash[i] *= flashDecay;
        this.baseline[i] *= baseDecay;
        this.cooldown[i] = Math.max(0, this.cooldown[i] - safeDt);
      }
      this.prevTransient *= pressDecay;
      return;
    }

    const rowBoosts = [signals.bass, (signals.bass + signals.mids) * 0.5, signals.mids, signals.treble];

    if (reduced) {
      const calmSmooth = 1 - Math.exp(-safeDt / 0.45);
      const flashDecay = Math.exp(-safeDt / 0.16);
      for (let i = 0; i < PAD_COUNT; i++) {
        const row = i >> 2;
        const energy = this.padEnergy(i, signals.spectrum, rowBoosts[row], scale);
        const targetGlow = clamp01(energy * 0.62);
        this.glow[i] += (targetGlow - this.glow[i]) * calmSmooth;
        this.press[i] += (targetGlow * 0.15 - this.press[i]) * calmSmooth;
        this.flash[i] *= flashDecay;
        this.baseline[i] += (energy - this.baseline[i]) * calmSmooth;
      }
      this.prevTransient = signals.transient;
      return;
    }

    const baseAlpha = 1 - Math.exp(-safeDt / 0.34);
    const pressDecay = Math.exp(-safeDt / 0.145);
    const flashDecay = Math.exp(-safeDt / 0.095);

    let bestBass = 0;
    let bestBassScore = -1;
    let bestMid = 4;
    let bestMidScore = -1;

    for (let i = 0; i < PAD_COUNT; i++) {
      const row = i >> 2;
      const energy = this.padEnergy(i, signals.spectrum, rowBoosts[row], scale);
      const flux = Math.max(0, energy - this.baseline[i]);
      this.baseline[i] += (energy - this.baseline[i]) * baseAlpha;
      this.cooldown[i] = Math.max(0, this.cooldown[i] - safeDt);

      const glowDecay = Math.exp(-safeDt / ROW_DECAY[row]);
      this.glow[i] *= glowDecay;
      this.press[i] *= pressDecay;
      this.flash[i] *= flashDecay;

      // Sustained musical glow + gentle resting finger weight on loud passages.
      const sustain = clamp01(energy * 0.52);
      if (sustain > this.glow[i]) this.glow[i] = sustain;
      const sustainPress = clamp01(energy * 0.24);
      if (sustainPress > this.press[i]) this.press[i] = sustainPress;

      // Crisp tactile hit when a pad's frequency region spikes above its moving baseline.
      const threshold = 0.055 + this.baseline[i] * 0.14;
      if (flux > threshold && energy > 0.1 && this.cooldown[i] <= 0) {
        const velocity = clamp01(0.32 + flux * 2.1 + energy * 0.35);
        this.strike(i, velocity, 0.065);
      }

      if (row === 0 && energy > bestBassScore) {
        bestBassScore = energy;
        bestBass = i;
      }
      if ((row === 1 || row === 2) && energy > bestMidScore) {
        bestMidScore = energy;
        bestMid = i;
      }
    }

    // Global musical beat onset punches the strongest kick/bass pad and a rhythmic mid pad.
    const beatJump = signals.transient - this.prevTransient;
    if (beatJump > 0.25 && signals.transient > 0.55) {
      const accent = clamp01(0.45 + signals.onset * 0.55) * Math.min(1.2, 0.7 + scale * 0.35);
      const kickPad = bestBassScore > 0.08 ? bestBass : this.beatCursor % 4;
      this.strike(kickPad, clamp01(accent), 0.08);
      if (signals.mids > 0.06 || signals.treble > 0.06) {
        const companion = bestMidScore > 0.08 ? bestMid : 4 + ((this.beatCursor + 1) % 8);
        this.strike(companion, clamp01(accent * 0.8), 0.08);
      }
      this.beatCursor = (this.beatCursor + 1) % PAD_COUNT;
    }
    this.prevTransient = signals.transient;
  }

  private strike(index: number, velocity: number, guardSeconds: number) {
    this.glow[index] = Math.max(this.glow[index], clamp01(velocity * 1.05));
    this.press[index] = Math.max(this.press[index], clamp01(velocity));
    this.flash[index] = Math.max(this.flash[index], clamp01(velocity * 0.95));
    this.cooldown[index] = guardSeconds;
  }

  private padEnergy(index: number, spectrum: Float32Array, rowBoost: number, scale: number): number {
    const [start, end] = BAND_RANGES[index];
    let peak = 0;
    let sum = 0;
    for (let bin = start; bin < end; bin++) {
      const value = clamp01(spectrum[bin] ?? 0);
      sum += value;
      if (value > peak) peak = value;
    }
    const avg = sum / Math.max(1, end - start);
    const row = index >> 2;
    const raw = (avg * 0.55 + peak * 0.45) * ROW_GAIN[row] + clamp01(rowBoost) * 0.14;
    return clamp01(Math.pow(raw, 0.92) * scale);
  }
}
