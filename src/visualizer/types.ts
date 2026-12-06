export const modes = ["smoke", "mist", "prism", "powder", "paint", "pads"] as const;
export type VisualMode = typeof modes[number];
export interface VisualPreferences { mode: VisualMode; lyrics: boolean }
export interface NativeAudioFrame { trackId: string | null; epoch:number; sequence:number; playing:boolean; available:boolean; bands:number[]; waveform:number[]; pcm?:number[]; rms:number; bass:number; mids:number; treble:number }
export type AnalysisStatus = "starting" | "live" | "paused" | "stale" | "unavailable";
export interface AudioSignals { spectrum:Float32Array; waveform:Float32Array; rms:number; bass:number; mids:number; treble:number; transient:number; onset:number; live:boolean }
/** Four colours from deep to bright highlight. */
export type Palette = readonly [string, string, string, string];
