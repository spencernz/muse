/* Types for the vendored Lemo-Opuscar reference-to-strokes painter (plate.js, MIT). Only what MiMu uses. */
import type { Strokes } from "./impasto.js";
export const seedRng: (s: number) => void;
export const rnd: () => number;
export interface RefLike { w: number; h: number; scale: number; pw: number; ph: number; ctx: CanvasRenderingContext2D; idc: CanvasRenderingContext2D; props: (Record<string, unknown> | null)[] }
export function paintRef(ref: RefLike, o?: { R?: number[]; T?: number; seed?: number; out?: Strokes; app?: (x: number, y: number, level: number) => number; rev?: (x: number, y: number) => number }): Strokes;
