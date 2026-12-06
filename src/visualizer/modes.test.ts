import { expect, it } from "vitest";
import { modes } from "./types";
import { defaultPreferences, loadPreferences, savePreferences, validatePreferences } from "./preferences";
import { randomPalette, rgb } from "./palettes";
import { renderSize, simulationSize } from "./render-quality";
import { PowderThrows, VisualSignals } from "./signals";
import { fogDecay } from "./engine";

it("offers all six modes and mixes four vivid colours at random", () => {
 expect(modes).toEqual(["smoke", "mist", "prism", "powder", "paint", "pads"]);
 for (const seed of [0, 0.25, 0.5, 0.75, 0.99]) {
  const palette = randomPalette(() => seed);
  expect(palette).toHaveLength(4);
  for (const colour of palette) { expect(colour).toMatch(/^#[0-9a-f]{6}$/); expect(rgb(colour).every((v) => v >= 0 && v <= 1)).toBe(true); }
  for (const colour of palette) { const c = rgb(colour); expect(Math.max(...c) - Math.min(...c)).toBeGreaterThan(0.35); }
 }
 expect(randomPalette(() => 0.1)).not.toEqual(randomPalette(() => 0.6));
});

it("validates saved preferences and falls back to defaults for old or corrupt values", () => {
 expect(validatePreferences({ effect: "fire", theme: "ember", intensity: 2 })).toEqual(defaultPreferences);
 expect(validatePreferences({ mode: "prism", palette: "rose", lyrics: true })).toEqual({ mode: "prism", lyrics: true });
 expect(validatePreferences({ mode: "spectrum", palette: "album", lyrics: "yes" })).toEqual(defaultPreferences);
 savePreferences({ mode: "mist", lyrics: false });
 expect(loadPreferences()).toEqual({ mode: "mist", lyrics: false });
 localStorage.setItem("muse.visual-effects.v2", "not json");
 expect(loadPreferences()).toEqual(defaultPreferences);
 localStorage.clear();
});

it("caps the pixel ratio at 2, lowers it with quality, and keeps the fog simulation at most 900 wide", () => {
 expect(renderSize(1000, 500, 3, 1)).toEqual({ width: 2000, height: 1000 });
 expect(renderSize(1000, 500, 2, 0.25)).toEqual({ width: 1000, height: 500 });
 expect(simulationSize(2400, 1200)).toEqual({ width: 900, height: 450 });
 const big = renderSize(2560, 1440, 2, 1); expect(big.width * big.height).toBeLessThanOrEqual(2560 * 1600 + 4000);
 expect(Math.max(...Object.values(renderSize(9000, 400, 2, 1)))).toBeLessThanOrEqual(8192);
 expect(simulationSize(600, 300)).toEqual({ width: 600, height: 300 });
});

it("moves the flow phase forward only, faster on loud bass, and flags kicks as bass transients", () => {
 const quiet = new VisualSignals(), loud = new VisualSignals();
 let previous = 0;
 for (let i = 0; i < 120; i++) {
  const beat = i % 30 === 0 ? 1 : 0.2;
  quiet.step(1 / 60, { bass: 0, mid: 0, high: 0 }, 1, 1);
  loud.step(1 / 60, { bass: beat, mid: 0.5, high: 0.3 }, 1, 1);
  expect(loud.flowPhase).toBeGreaterThanOrEqual(previous);
  previous = loud.flowPhase;
 }
 expect(loud.flowPhase).toBeGreaterThan(quiet.flowPhase);
 const kicks = new VisualSignals();
 for (let i = 0; i < 120; i++) kicks.step(1 / 60, { bass: 0.2, mid: 0, high: 0 }, 1, 1);
 expect(kicks.kick).toBeLessThan(0.05);
 kicks.step(1 / 60, { bass: 1, mid: 0, high: 0 }, 1, 1);
 expect(kicks.kick).toBeGreaterThan(1);
});

it("decays fog by frame time so trails last the same at any frame rate", () => {
 expect(fogDecay("smoke", 1 / 30)).toBeCloseTo(fogDecay("smoke", 1 / 60) ** 2, 10);
 for (const mode of ["smoke", "mist"] as const) { expect(fogDecay(mode, 1 / 60)).toBeGreaterThan(0.9); expect(fogDecay(mode, 1 / 60)).toBeLessThan(1); }
});

it("auto-levels quiet audio so it drives the visual about as strongly as loud audio", () => {
 const quiet = new VisualSignals(), loud = new VisualSignals();
 for (let i = 0; i < 240; i++) { quiet.step(1 / 60, { bass: 0.15, mid: 0.12, high: 0.1 }, 1, 1); loud.step(1 / 60, { bass: 0.9, mid: 0.8, high: 0.7 }, 1, 1); }
 expect(quiet.bass).toBeGreaterThan(0.6); expect(Math.abs(quiet.bass - loud.bass)).toBeLessThan(0.1);
 const silent = new VisualSignals(); for (let i = 0; i < 240; i++) silent.step(1 / 60, { bass: 0.01, mid: 0.01, high: 0.01 }, 1, 1);
 expect(silent.bass).toBeLessThan(0.1);
});

it("throws colour powder on kicks (at most every 0.16 s), drifts softly without music, and keeps six throws for three seconds", () => {
 const throws = new PowderThrows(() => 0.5);
 const live = (time: number, kick: number) => Array.from(throws.step(time, kick, true));
 expect(live(0, 0).every((v) => v === -1)).toBe(true);
 let d = live(1, 0.9); expect(d[0]).toBeCloseTo(0.5, 5); expect(d[1]).toBeCloseTo(0.21, 5); expect(d[2]).toBe(0);
 d = live(1.1, 0.9); expect(d[6]).toBe(-1);                       // too soon after the last throw
 for (let i = 1; i <= 8; i++) live(1 + i * 0.2, 0.9);
 d = live(2.8, 0); expect(d.filter((_, i) => i % 4 === 2 && d[i] >= 0)).toHaveLength(6);
 d = live(9, 0); expect(d.every((v) => v === -1)).toBe(true);    // all older than three seconds
 const idle = new PowderThrows(() => 0.2);
 expect(idle.step(0, 0, false)[2]).toBe(0); expect(idle.step(1, 0, false)[6]).toBe(-1); expect(idle.step(1.6, 0, false)[6]).toBe(0);
 expect(fogDecay("powder", 1 / 60)).toBeGreaterThan(fogDecay("smoke", 1 / 60));
});
