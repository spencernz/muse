import { Impasto, KNIFE, Strokes, type Batch } from "./impasto/impasto.js";
import { paintRef, rnd, seedRng, type RefLike } from "./impasto/plate.js";

/* "Oil painting": the album cover repainted with palette-knife strokes (Lemo-Opuscar's impasto engine).
   The square cover stays whole in the centre; its edges continue outward as looser, darker strokes to fill
   the wide frame. The music moves the light (a grazing rake on peaks), drags fresh knife strokes on kicks and
   drains colour towards grey in quiet passages. A new song is painted over the old one in a left-to-right sweep. */

const W = 1280, H = 720, SWEEP = 2.4, K = 7;
type RGB = [number, number, number];
interface Plate { batch: Batch; under: WebGLTexture; start: number; source: ImageData; ground: RGB }
interface Burst { x: number; y: number; ang: number; len: number; wid: number; c: RGB; c2: RGB; seed: number; born: number; app: number; life: number }
export interface PaintSignals { bass: number; mid: number; high: number; kick: number }

const lum = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
function kmeans(px: Uint8ClampedArray, n: number, k: number): number[][] {
  seedRng(3);
  const cent: number[][] = [];
  for (let i = 0; i < k; i++) { const j = ((rnd() * n) | 0) * 4; cent.push([px[j], px[j + 1], px[j + 2]]); }
  const idx = Array.from({ length: Math.min(n, 6000) }, () => ((rnd() * n) | 0) * 4);
  for (let it = 0; it < 8; it++) {
    const s = cent.map(() => [0, 0, 0, 0]);
    for (const j of idx) { let b = 0, bd = Infinity; for (let c = 0; c < k; c++) { const d = (px[j] - cent[c][0]) ** 2 + (px[j + 1] - cent[c][1]) ** 2 + (px[j + 2] - cent[c][2]) ** 2; if (d < bd) { bd = d; b = c; } } s[b][0] += px[j]; s[b][1] += px[j + 1]; s[b][2] += px[j + 2]; s[b][3]++; }
    for (let c = 0; c < k; c++) if (s[c][3]) cent[c] = [s[c][0] / s[c][3], s[c][1] / s[c][3], s[c][2] / s[c][3]];
  }
  return cent;
}
function context(w: number, h: number) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true }); if (!ctx) throw new Error("Canvas unavailable");
  return ctx;
}

export class PaintingRenderer {
  readonly canvas: HTMLCanvasElement;
  private engine: Impasto; private plates: Plate[] = []; private bursts: Burst[] = []; private dyn = new Strokes(1024);
  private lightAng = -2.3; private lastKick = -1e9; private energy = 0; private peak = 0; private seed = 0;
  constructor(host: HTMLElement) {
    this.canvas = document.createElement("canvas"); this.canvas.className = "visual-painting"; this.canvas.setAttribute("aria-hidden", "true");
    host.appendChild(this.canvas);
    try { this.engine = new Impasto(this.canvas, { W, H, ss: 2 }); }
    catch (error) { this.canvas.remove(); throw error; }
  }
  /** Paints a square cover canvas; with `paintOver`, the new painting is laid over the old one in a sweep. */
  setCover(cover: HTMLCanvasElement, time: number, paintOver: boolean) {
    const plate = this.plate(cover, paintOver);
    plate.start = paintOver ? time + 0.05 : -1e6;
    this.plates = paintOver ? [...this.plates.slice(-1), plate] : [plate];
    this.bursts = [];
  }
  private plate(src: HTMLCanvasElement, sweep: boolean): Plate {
    const N = src.width, scale = 0.5, pw = W * scale, ph = H * scale;
    const ctx = context(pw, ph), idc = context(pw, ph);
    // the cover whole in the centre; its outermost pixel columns are stretched out to fill the sides, softly darkened
    const side = ph, left = (pw - side) / 2, edge = Math.max(1, N / 128);
    ctx.save(); ctx.filter = "blur(4px)";
    ctx.drawImage(src, 0, 0, edge, N, -8, -8, left + 16, side + 16);
    ctx.drawImage(src, N - edge, 0, edge, N, left + side - 8, -8, left + 16, side + 16);
    ctx.restore();
    for (const [x0, x1] of [[0, left], [pw, left + side]]) { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, "rgba(8,6,4,.34)"); g.addColorStop(1, "rgba(8,6,4,0)"); ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), side); }
    ctx.drawImage(src, left, 0, side, side);
    // colour regions: strokes never cross from one region into another, so the cover's shapes stay readable
    const img = ctx.getImageData(0, 0, pw, ph), d = img.data, n = pw * ph, cent = kmeans(d, n, K);
    let lab = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const j = i * 4; let b = 0, bd = Infinity; for (let c = 0; c < K; c++) { const e = (d[j] - cent[c][0]) ** 2 + (d[j + 1] - cent[c][1]) ** 2 + (d[j + 2] - cent[c][2]) ** 2; if (e < bd) { bd = e; b = c; } } lab[i] = b; }
    for (let pass = 0; pass < 2; pass++) {
      const out = new Uint8Array(lab), cnt = new Uint8Array(K);
      for (let y = 1; y < ph - 1; y++) for (let x = 1; x < pw - 1; x++) { cnt.fill(0); let best = lab[y * pw + x], bc = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = lab[(y + dy) * pw + x + dx]; if (++cnt[v] > bc) { bc = cnt[v]; best = v; } } out[y * pw + x] = best; }
      lab = out;
    }
    // the sides share the cover's region ids, so strokes run straight across the cover's edge with no seam
    const ids = idc.createImageData(pw, ph);
    for (let i = 0; i < n; i++) { ids.data[i * 4] = lab[i] + 1; ids.data[i * 4 + 3] = 255; }
    idc.putImageData(ids, 0, 0);
    seedRng(11);
    const fall = Array.from({ length: K }, () => (rnd() - 0.5) * 50);
    const props: RefLike["props"] = [null];
    for (let c = 0; c < K; c++) props.push({ dir: "edge", maxR: 1e9, type: KNIFE, hgt: 1, jit: 0.07, len: 1, wid: 1, fallback: fall[c], detail: 1, group: c + 1 });
    const app = sweep ? (x: number, y: number, level: number) => (x / W) * SWEEP * 0.8 + level * 0.18 + ((x * 13.1 + y * 7.7) % 1) * 0.12 : () => 0;
    const strokes = paintRef({ w: W, h: H, scale, pw, ph, ctx, idc, props }, { R: [34, 17, 8, 4], T: 15, seed: 5, app });
    const darkest = cent.map((c) => c.map((v) => v / 255)).sort((a, b) => lum(a) - lum(b))[0] as RGB;
    return { batch: this.engine.batch(strokes.data()), under: this.engine.texture(ctx.canvas, 1.5), start: 0, source: ctx.getImageData(0, 0, pw, ph), ground: darkest };
  }
  private sample(plate: Plate, x: number, y: number): RGB {
    const s = plate.source, px = Math.min(s.width - 1, Math.max(0, (x * 0.5) | 0)), py = Math.min(s.height - 1, Math.max(0, (y * 0.5) | 0)), j = (py * s.width + px) * 4;
    return [s.data[j] / 255, s.data[j + 1] / 255, s.data[j + 2] / 255];
  }
  draw(time: number, dt: number, s: PaintSignals, reduced: boolean) {
    const top = this.plates[this.plates.length - 1]; if (!top) return;
    if (this.plates.length > 1 && time > top.start + SWEEP + 1.2) this.plates = [top];
    this.energy += ((s.bass + s.mid + s.high) / 3 - this.energy) * (1 - Math.exp(-dt / 0.8));
    this.peak = Math.max(this.peak * Math.exp(-dt * 1.6), s.bass > 0.85 ? 1 : 0);
    // kicks drag a few fresh knife strokes across the painting in its own colours; they settle, then fade
    if (!reduced && s.kick > 0.55 && time - this.lastKick > 0.28) {
      this.lastKick = time; seedRng((this.seed = (this.seed + 7919) % 99991));
      const count = 5 + ((s.kick * 5) | 0), x0 = rnd() * W, y0 = H * (0.15 + rnd() * 0.6), ang = (rnd() - 0.5) * 1.2 + rnd() * 3.1;
      for (let i = 0; i < count; i++) {
        const along = (i - count / 2) * 58, x = x0 + Math.cos(ang) * along + (rnd() - 0.5) * 30, y = y0 + Math.sin(ang) * along + (rnd() - 0.5) * 30;
        const base = this.sample(top, x, y), l = lum(base), vivid = base.map((v) => Math.min(1, (v - l) * 1.5 + l + 0.06)) as RGB;
        this.bursts.push({ x, y, ang: ang + (rnd() - 0.5) * 0.4, len: 70 + rnd() * 70, wid: 26 + rnd() * 22, c: vivid, c2: base, seed: rnd() * 1000, born: time, app: i * 0.05, life: 2.6 + rnd() });
      }
      this.bursts = this.bursts.slice(-160);
    }
    this.bursts = this.bursts.filter((b) => time - b.born < b.life);
    // light: a slow swing, dropping to a graze on peaks so every ridge of paint catches it; quiet drains colour
    this.lightAng += dt * (reduced ? 0.02 : 0.08 + s.mid * 0.25);
    const graze = reduced ? 0 : Math.min(1, this.peak * 0.7 + s.bass * 0.35), z = 0.78 - graze * 0.52, sp = Math.sqrt(1 - z * z);
    const grey = Math.max(0, 0.38 - this.energy * 0.75);
    const E = this.engine;
    E.begin(top.ground);
    for (const p of this.plates) {
      if (p === this.plates[0]) E.under(p.under, W, H, { t: time, grey, reveal: 1e6 });
      E.draw(p.batch, { t: time, appear: p.start, appDur: 0.22, grey, reveal: 1e6, run: 1 });
    }
    this.dyn.clear();
    for (const b of this.bursts) {
      const fade = 1 - Math.max(0, (time - b.born - b.life + 0.9) / 0.9);
      this.dyn.push({ x: b.x, y: b.y, ang: b.ang, len: b.len, wid: b.wid, c: b.c, c2: b.c2, seed: b.seed, type: KNIFE, app: b.born + b.app, alpha: Math.max(0, fade), hgt: 1.25 });
    }
    if (this.dyn.n) E.drawNow(this.dyn.data(), { t: time, appear: 0, appDur: 0.18, grey: grey * 0.6, reveal: 1e6 });
    E.finish({ light: [Math.cos(this.lightAng) * sp, Math.sin(this.lightAng) * sp, z], norm: 3 + graze * 2.6, amb: 0.74 + this.energy * 0.06, dif: 0.3 + graze * 0.14,
      spec: 0.14 + s.high * 0.22, shin: 28, ao: 1.25, ground: top.ground, vig: 0.26, sat: 1.12, contrast: 1.05, weave: 0.1 });
  }
  dispose() {
    const gl = this.engine.gl; gl.getExtension("WEBGL_lose_context")?.loseContext(); this.canvas.remove(); this.plates = []; this.bursts = [];
  }
}

/** A square cover canvas: the image if there is one, otherwise a colour field seeded from the title and artist (same song, same painting). */
export function coverCanvas(image: HTMLImageElement | null, title: string, artist: string, size = 512) {
  const ctx = context(size, size), s = size;
  if (image) { const iw = image.naturalWidth, ih = image.naturalHeight, m = Math.min(iw, ih); ctx.drawImage(image, (iw - m) / 2, (ih - m) / 2, m, m, 0, 0, s, s); return ctx.canvas; }
  let h = 2166136261; for (const ch of `${title}\u0000${artist}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const hue = r() * 360, warm = r() < 0.5, hsl = (dh: number, sat: number, l: number) => `hsl(${(hue + dh + 360) % 360} ${sat}% ${l}%)`;
  const bands = 2 + ((r() * 2) | 0), cuts = [0];
  for (let i = 1; i < bands; i++) cuts.push((i / bands + (r() - 0.5) * 0.15) * s);
  cuts.push(s);
  for (let i = 0; i < bands; i++) { const g = ctx.createLinearGradient(0, cuts[i], 0, cuts[i + 1]), l = 18 + i * (50 / bands) + r() * 8; g.addColorStop(0, hsl(i * (warm ? 18 : -22), 55 + r() * 25, l)); g.addColorStop(1, hsl(i * (warm ? 18 : -22) + 10, 50 + r() * 25, l + 8)); ctx.fillStyle = g; ctx.fillRect(0, cuts[i], s, cuts[i + 1] - cuts[i] + 1); }
  const cx = s * (0.3 + r() * 0.4), cy = s * (0.25 + r() * 0.3), rad = s * (0.1 + r() * 0.12);
  ctx.fillStyle = hsl(180, 70 + r() * 20, 62 + r() * 15); ctx.beginPath();
  if (r() < 0.5) ctx.arc(cx, cy, rad, 0, 7); else { ctx.moveTo(cx - rad, cy + rad); ctx.arc(cx, cy + rad, rad, Math.PI, 0); ctx.closePath(); }
  ctx.fill();
  ctx.fillStyle = hsl(warm ? -30 : 30, 40, 12 + r() * 8); ctx.beginPath(); ctx.moveTo(0, s * (0.8 + r() * 0.1));
  for (let i = 1; i <= 6; i++) ctx.lineTo((i / 6) * s, s * (0.72 + r() * 0.18));
  ctx.lineTo(s, s); ctx.lineTo(0, s); ctx.fill();
  return ctx.canvas;
}
