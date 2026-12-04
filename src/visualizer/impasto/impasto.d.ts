/* Types for the vendored Lemo-Opuscar impasto renderer (impasto.js, MIT). Only what MiMu uses. */
export const F: number;
export const KNIFE: number, BRUSH: number, DAB: number, LINE: number;
export type RGB = [number, number, number] | number[];
export interface StrokeInput { x: number; y: number; ang?: number; len: number; wid: number; c?: RGB; c2?: RGB; seed?: number; type?: number; rev?: number; app?: number; alpha?: number; hgt?: number; bend?: number; skew?: number; taper?: number }
export class Strokes { constructor(cap?: number); n: number; push(o: StrokeInput): this; data(): Float32Array; clear(): this }
export interface Batch { count: number }
export interface DrawOptions { t?: number; reveal?: number; revDur?: number; appear?: number; appDur?: number; alpha?: number; hgt?: number; grey?: number; wet?: number; run?: number; widMul?: number; n?: number }
export interface PostOptions { light?: number[]; norm?: number; amb?: number; dif?: number; spec?: number; shin?: number; ao?: number; ground?: number[]; lift?: number[]; gain?: number[]; sat?: number; expo?: number; vig?: number; contrast?: number; weave?: number; lightCol?: number[] }
export class Impasto {
  constructor(canvas: HTMLCanvasElement, o?: { W?: number; H?: number; ss?: number });
  W: number; H: number; gl: WebGL2RenderingContext;
  batch(data: Float32Array, dynamic?: boolean): Batch;
  begin(ground?: number[]): void;
  draw(b: Batch, o?: DrawOptions): void;
  texture(canvas: HTMLCanvasElement, blur?: number): WebGLTexture;
  under(tex: WebGLTexture, w: number, h: number, o?: DrawOptions): void;
  drawNow(data: Float32Array, o?: DrawOptions): void;
  finish(p?: PostOptions): void;
}
