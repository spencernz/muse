import { audioAnalyzer } from "./audio-analyzer";
import { randomPalette, rgb } from "./palettes";
import { useMuse } from "../store";
import { renderSize } from "./render-quality";
import { AtmosphereRenderer } from "./renderer";
import { coverCanvas, PaintingRenderer } from "./painting";
import { PadControllerState } from "./pads";
import { artwork } from "../native";
import { PowderThrows, VisualSignals } from "./signals";
import { modes, type Palette, type VisualPreferences } from "./types";

/* Colours and pattern seed are kept per song outside the engine, so remounting mid-song (switching apps, minimising) keeps them. */
const looks = new Map<string, { palette: Palette; seed: number }>();
function lookFor(track: string | undefined) {
 const key = track ?? "";
 let look = looks.get(key);
 if (!look) { look = { palette: randomPalette(), seed: Math.random() * 10 }; looks.set(key, look); if (looks.size > 64) looks.delete(looks.keys().next().value!); }
 return look;
}

/* Fixed, tuned settings: the user asked for no settings panel. */
const FORCE = 1.45, FLOW = 1, TRAILS = 0.78, SOFTNESS = 0.35, SMOOTHING = 0.25;
export function fogDecay(mode: VisualPreferences["mode"], dt: number) {
 // Powder hangs in the air longest, mist next, smoke clears fastest.
 const perFrame = mode === "powder" ? 0.978 + TRAILS * 0.015 : mode === "mist" ? 0.955 + TRAILS * 0.032 : 0.94 + TRAILS * 0.055;
 return Math.pow(perFrame, Math.max(0, dt) * 60);
}

/** Runs the visual: one animation loop, audio shaping, adaptive resolution and a calm fallback without WebGL. */
export class VisualizerEngine {
 private renderer: AtmosphereRenderer | undefined; private frame = 0; private last = 0; private time = 0; private quality = 1; private slow = 0; private fast = 0;
 private signals = new VisualSignals(SMOOTHING); private fft = new Uint8Array(64); private seed: number; private observer: ResizeObserver; private destroyed = false; private fallbackCanvas: HTMLCanvasElement | undefined; private interval = 1 / 60; private powder = new PowderThrows(); private noThrows = new Float32Array(24).fill(-1);
 private painting: PaintingRenderer | undefined; private paintUnavailable = false; private painted: string | null | undefined = null; private coverToken = 0;
 private pads = new PadControllerState();
 private palette: Palette; private colours: [number, number, number][]; private target: [number, number, number][]; private track: string | undefined; private stopTrack: () => void;
 constructor(private canvas: HTMLCanvasElement, private preferences: VisualPreferences, private reduced: boolean, private onFallback: () => void) {
  // Each song gets a fresh random colour mix; the visual blends into it.
  this.track = useMuse.getState().playback.current?.id;
  const look = lookFor(this.track); this.palette = look.palette; this.seed = look.seed; this.colours = this.palette.map(rgb); this.target = this.colours.map((c) => [...c] as [number, number, number]);
  this.stopTrack = useMuse.subscribe((state) => { const id = state.playback.current?.id; if (id !== this.track) { this.track = id; this.palette = lookFor(id).palette; this.target = this.palette.map(rgb); if (!this.renderer) this.paintFallback(); this.syncPainting(); } });
  try { this.renderer = new AtmosphereRenderer(canvas); } catch { this.renderer = undefined; }
  this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas); this.resize();
  if (!this.renderer) { this.paintFallback(); this.onFallback(); return; }
  this.syncPainting();
  this.frame = requestAnimationFrame(this.draw);
 }
 update(preferences: VisualPreferences, reduced: boolean) {
  const changed = preferences.mode !== this.preferences.mode;
  this.preferences = preferences; this.reduced = reduced;
  if (changed) { this.renderer?.clear(); this.pads.reset(); }
  if (!this.renderer) this.paintFallback(); else this.syncPainting();
 }
 /** Oil painting draws the cover with its own WebGL2 canvas over the fog one; without WebGL2 it falls back to the smoke. */
 private syncPainting() {
  const want = this.preferences.mode === "paint" && !this.paintUnavailable && !this.destroyed;
  if (!want) { if (this.painting) { this.painting.dispose(); this.painting = undefined; this.painted = null; this.canvas.style.visibility = ""; } return; }
  if (!this.painting) {
   const host = this.canvas.parentElement; if (!host) return;
   try { this.painting = new PaintingRenderer(host); } catch { this.paintUnavailable = true; return; }
   this.canvas.style.visibility = "hidden";
  }
  const track = useMuse.getState().playback.current;
  const id = track?.id;
  if (id === this.painted) return;
  const paintOver = this.painted !== null; this.painted = id;
  const token = ++this.coverToken, title = track?.title ?? "", artist = track?.artist ?? "";
  const paint = (image: HTMLImageElement | null) => {
   if (token !== this.coverToken || !this.painting) return;
   try { this.painting.setCover(coverCanvas(image, title, artist), this.time, paintOver); } catch { this.dropPainting(); }
  };
  const src = artwork(track?.cover);
  if (!src) { paint(null); return; }
  const image = new Image(); image.crossOrigin = "anonymous"; image.decoding = "async";
  image.onload = () => paint(image); image.onerror = () => paint(null); image.src = src;
 }
 private dropPainting() { this.painting?.dispose(); this.painting = undefined; this.paintUnavailable = true; this.canvas.style.visibility = ""; }
 private resize() {
  const bounds = this.canvas.getBoundingClientRect();
  const size = renderSize(bounds.width, bounds.height, window.devicePixelRatio || 1, this.quality);
  if (this.renderer) { try { this.renderer.resize(size.width, size.height); } catch { this.fail(); } }
  else this.paintFallback();
 }
 private fail() { this.renderer?.dispose(); this.renderer = undefined; cancelAnimationFrame(this.frame); this.paintFallback(); this.onFallback(); }
 /** The WebGL canvas cannot also give a 2D context, so the calm fallback draws on its own canvas laid over it. */
 private paintFallback() {
  if (!this.fallbackCanvas) {
   const canvas = document.createElement("canvas"); canvas.setAttribute("aria-hidden", "true"); canvas.className = "visual-fallback";
   this.canvas.parentElement?.appendChild(canvas); this.fallbackCanvas = canvas;
  }
  const canvas = this.fallbackCanvas, bounds = this.canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(bounds.width)); canvas.height = Math.max(1, Math.round(bounds.height));
  const context = canvas.getContext("2d"); if (!context) return;
  const [a, b, c] = this.palette; const { width, height } = canvas;
  const gradient = context.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.7);
  gradient.addColorStop(0, `${c}55`); gradient.addColorStop(0.45, `${b}33`); gradient.addColorStop(1, "#03040a");
  context.fillStyle = "#03040a"; context.fillRect(0, 0, width, height); context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  context.fillStyle = `${a}22`; context.fillRect(0, 0, width, height);
 }
 private draw = (now: number) => {
  if (this.destroyed || !this.renderer) return;
  this.frame = requestAnimationFrame(this.draw);
  const elapsed = this.last ? (now - this.last) / 1000 : 1 / 60;
  // While paused, idle or with reduced motion, about 12 frames a second is plenty and saves the battery.
  const calm = this.reduced || !audioAnalyzer.processor.signals.live;
  if (calm && elapsed < 0.08) return;
  const dt = Math.min(0.1, elapsed); this.last = now;
  // Track the display's own frame interval so a 30 Hz screen is not mistaken for a slow GPU.
  if (!calm) this.interval = Math.min(0.05, this.interval + (dt - this.interval) * (dt < this.interval ? 0.2 : 0.002));
  const processor = audioAnalyzer.processor; processor.step(dt);
  const s = processor.signals, live = s.live, gain = this.reduced ? 0.2 : 1;
  this.time += dt * (this.reduced ? 0.15 : 1);
  const t = this.time;
  this.signals.step(dt, live ? { bass: s.bass, mid: s.mids, high: s.treble } : { bass: 0, mid: 0, high: 0 }, gain, FLOW);
  for (let i = 0; i < 64; i++) {
   if (live) this.fft[i] = Math.round(Math.max(0, Math.min(1, s.spectrum[i])) * 255);
   else { const n = i / 64; this.fft[i] = Math.round((Math.sin(n * 10 - t * 1.6) * 0.5 + 0.5) * 34 * (1 - n * 0.7)); }
  }
  const idleBass = live ? 0 : 0.14 + 0.06 * Math.sin(t * 1.1);
  const idleMid = live ? 0 : 0.11 + 0.05 * Math.cos(t * 0.85);
  const idleHigh = live ? 0 : 0.08 + 0.04 * Math.sin(t * 1.5);
  const mode = this.preferences.mode, blend = 1 - Math.exp(-dt / 0.35);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) this.colours[i][j] += (this.target[i][j] - this.colours[i][j]) * blend;
  if (this.painting) {
   try { this.painting.draw(t, dt, { bass: Math.max(this.signals.bass, idleBass) * gain, mid: Math.max(this.signals.mid, idleMid) * gain, high: Math.max(this.signals.high, idleHigh) * gain, kick: this.signals.kick * gain }, this.reduced); }
   catch { this.dropPainting(); }
   return;
  }
  if (mode === "pads") {
   this.pads.step(dt, s, 1, this.reduced);
   try {
    this.renderer.drawPads({ time: t, motion: this.reduced ? 0 : 1, colours: this.colours, glow: this.pads.glow, press: this.pads.press, flash: this.pads.flash });
   } catch { this.fail(); return; }
  } else {
   try {
    this.renderer.draw({
     mode: (mode === "paint" ? 0 : modes.indexOf(mode)) as 0 | 1 | 2 | 3, time: t, dt,
     bursts: mode === "powder" ? this.powder.step(t, this.signals.kick, live) : this.noThrows,
     bass: Math.max(this.signals.bass, idleBass) * gain, mid: Math.max(this.signals.mid, idleMid) * gain, high: Math.max(this.signals.high, idleHigh) * gain, kick: this.signals.kick * gain,
     phase: this.signals.flowPhase, seed: this.seed, gain, decay: fogDecay(mode, dt), force: FORCE, flow: FLOW, softness: SOFTNESS,
     center: [0.5 + 0.22 * Math.sin(t * 0.37), 0.5 + 0.14 * Math.cos(t * 0.29)], colours: this.colours, fft: this.fft,
    });
   } catch { this.fail(); return; }
  }
  // Drop resolution after sustained slow frames; restore it after a long smooth stretch.
  if (calm) return;
  if (dt > this.interval * 1.5) { this.fast = 0; if (++this.slow > 90 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality * 0.8); this.slow = 0; this.resize(); } }
  else { this.slow = Math.max(0, this.slow - 1); if (dt < this.interval * 1.15 && ++this.fast > 600 && this.quality < 1) { this.quality = Math.min(1, this.quality * 1.15); this.fast = 0; this.resize(); } }
 };
 dispose() { this.stopTrack(); this.destroyed = true; cancelAnimationFrame(this.frame); this.observer.disconnect(); this.renderer?.dispose(); this.renderer = undefined; this.fallbackCanvas?.remove(); this.painting?.dispose(); this.painting = undefined; this.canvas.style.visibility = ""; }
}
