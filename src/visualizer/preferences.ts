import { modes, type VisualPreferences } from "./types";
const key = "muse.visual-effects.v2";
export const defaultPreferences: VisualPreferences = { mode: "smoke", lyrics: false };
export function validatePreferences(value: unknown): VisualPreferences {
 const v = (value && typeof value === "object" ? value : {}) as Partial<VisualPreferences>;
 return {
  mode: modes.includes(v.mode!) ? v.mode! : defaultPreferences.mode,
  lyrics: v.lyrics === true,
 };
}
export function loadPreferences(): VisualPreferences {
 try { return validatePreferences(JSON.parse(localStorage.getItem(key) ?? "null")); } catch { return validatePreferences(null); }
}
export function savePreferences(value: VisualPreferences) {
 try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional; the player must remain usable. */ }
}
