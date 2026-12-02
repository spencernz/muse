import type { Palette } from "./types";
const hex = (h: number, s: number, l: number) => {
 const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
 const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
 return "#" + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
};
/** A vivid, harmonious split-complementary mix (deep base to silky highlight) so colour bands stand out richly without harsh RGB clashes. */
export function randomPalette(random: () => number = Math.random): Palette {
 const h = random() * 360, dir = random() < 0.5 ? 1 : -1;
 return [
  hex(h, 0.86, 0.46),
  hex((h + dir * 55 + 360) % 360, 0.88, 0.54),
  hex((h + dir * 185 + 360) % 360, 0.88, 0.58),
  hex((h + dir * 240 + 360) % 360, 0.85, 0.68),
 ];
}
export function rgb(colour: string): [number, number, number] {
 const n = Number.parseInt(colour.slice(1), 16);
 return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
