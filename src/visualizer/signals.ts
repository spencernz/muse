/** Audio shaping on top of the analyzer: auto-levelling, extra smoothing, a kick-flux detector and a flow phase that only moves forward. */
export class VisualSignals {
 bass = 0; mid = 0; high = 0; kick = 0; flowPhase = 0; private slowBass = 0; private peaks = [0, 0, 0];
 constructor(private smoothing = 0.5) {}
 step(dt: number, raw: { bass: number; mid: number; high: number }, gain: number, speed: number) {
  const t = Math.max(0, Math.min(0.1, dt));
  // Scale each band by its recent peak (decaying over ~4 s) so quiet and loud songs both drive the visual fully.
  const level = (value: number, i: number) => { this.peaks[i] = Math.max(value, this.peaks[i] * Math.exp(-t / 4)); return Math.min(1, value / Math.max(0.12, this.peaks[i]) * 0.85); };
  // Kicks are bass jumps over its slow average, measured on raw bass against the peak from before this frame.
  const flux = Math.max(0, raw.bass - this.slowBass * 1.05) / Math.max(0.12, this.peaks[0]);
  this.slowBass += (raw.bass - this.slowBass) * (1 - Math.exp(-t * 1.5));
  raw = { bass: level(raw.bass, 0), mid: level(raw.mid, 1), high: level(raw.high, 2) };
  const k = 1 - Math.exp(-t / (0.02 + this.smoothing * 0.4));
  this.bass += (raw.bass - this.bass) * k;
  this.mid += (raw.mid - this.mid) * k;
  this.high += (raw.high - this.high) * k;
  this.kick = Math.max(this.kick * Math.exp(-t * 6), flux * 2.5);
  this.flowPhase += t * speed * (0.7 + this.bass * 2.0 * gain + this.mid * 0.8 * gain + this.kick * 0.6 * gain);
  return this;
 }
}

/** Colour powder throws (colour-run style, thrown upward from low down): a kick throws a clump (at most every 0.16 s); with no music, a soft one every 1.5 s.
 * Up to six are live; each is (uv x, uv y, age, colour channel) for the shader, with age -1 marking an empty slot. */
export class PowderThrows {
 private list: { x: number; y: number; born: number; channel: number }[] = []; private last = -1e9; private channel = 0;
 readonly data = new Float32Array(24);
 constructor(private random: () => number = Math.random) {}
 step(time: number, kick: number, live: boolean) {
  if (live ? kick > 0.5 && time - this.last > 0.16 : time - this.last > 1.5) {
   this.last = time;
   this.channel = (this.channel + 1 + Math.floor(this.random() * 2)) % 3;
   this.list.push({ x: 0.15 + this.random() * 0.7, y: 0.1 + this.random() * 0.22, born: time, channel: this.channel });   // thrown up from the lower part of the screen
  }
  this.list = this.list.filter((b) => time - b.born < 3).slice(-6);
  this.data.fill(-1);
  this.list.forEach((b, i) => this.data.set([b.x, b.y, time - b.born, b.channel], i * 4));
  return this.data;
 }
}
