/** Canvas size for the display pass: devicePixelRatio is capped at 2, scaled down further when frames run slow. */
export const MAX_PIXELS = 2560 * 1600, MAX_SIDE = 8192;
export function renderSize(width: number, height: number, dpr: number, quality: number) {
 const area = Math.max(1, width * height);
 // Pixel ratio at most 2, total pixels at most about 4M and either side at most 8192, then scaled by quality.
 const ratio = Math.min(Math.max(1, dpr || 1), 2, Math.sqrt(MAX_PIXELS / area), MAX_SIDE / Math.max(1, width, height)) * Math.max(0.5, Math.min(1, quality));
 return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}
/** Fog simulation size: at most 900 pixels wide, keeping the canvas aspect ratio. */
export function simulationSize(width: number, height: number) {
 const w = Math.max(1, Math.min(900, Math.round(width)));
 return { width: w, height: Math.max(1, Math.round((w * Math.max(1, height)) / Math.max(1, width))) };
}
