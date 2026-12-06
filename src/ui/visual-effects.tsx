import { AudioLines, Check, ChevronDown, Maximize2, X } from 'lucide-react';
import { listen } from '@tauri-apps/api/event';
import { native } from '../native';
import { VisualFullscreenSession } from '../visualizer/fullscreen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { audioAnalyzer } from '../visualizer/audio-analyzer';
import { VisualizerEngine } from '../visualizer/engine';
import { loadPreferences } from '../visualizer/preferences';
import { modes, type AnalysisStatus, type VisualMode, type VisualPreferences } from '../visualizer/types';

const modeNames = { smoke: 'Swirling smoke', mist: 'Rising mist', prism: 'Kaleido prism', powder: 'Colour powder', paint: 'Oil painting', pads: 'MIDI pads' } as const;
const statusNames: Record<AnalysisStatus, string | null> = { starting: null, live: null, paused: 'Paused', stale: 'Audio signal interrupted · playback is unaffected', unavailable: 'Ambient preview · audio analysis is unavailable' };
/** The effect picker: a chevron button named for the current effect, opening a menu of all five above it. */
function EffectMenu({ mode, onChange }: { mode: VisualMode; onChange: (mode: VisualMode) => void }) {
 const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), items = useRef<(HTMLButtonElement | null)[]>([]);
 useEffect(() => {
  if (!open) return;
  items.current[modes.indexOf(mode)]?.focus();
  const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
  document.addEventListener('pointerdown', outside); return () => document.removeEventListener('pointerdown', outside);
  // Focus moves to the checked effect only when the menu opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [open]);
 function close(focus = true) { setOpen(false); if (focus) button.current?.focus(); }
 function key(event: React.KeyboardEvent) {
  const list = items.current, at = list.indexOf(document.activeElement as HTMLButtonElement), last = modes.length - 1;
  const move = (index: number) => { event.preventDefault(); list[index]?.focus(); };
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
  else if (event.key === 'Tab') close(false);
  else if (event.key === 'ArrowDown') move(at < 0 || at === last ? 0 : at + 1);
  else if (event.key === 'ArrowUp') move(at <= 0 ? last : at - 1);
  else if (event.key === 'Home') move(0);
  else if (event.key === 'End') move(last);
 }
 return <div className="visual-effect-picker" ref={root} onKeyDown={open ? key : undefined}>
  <button ref={button} className="iconbtn visual-effect-button" aria-haspopup="menu" aria-expanded={open} aria-label={`Visual effect: ${modeNames[mode]}`} title={`Visual effect: ${modeNames[mode]}`}
   onClick={() => setOpen(value => !value)} onKeyDown={event => { if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); setOpen(true); } }}>
   <ChevronDown size={16} aria-hidden="true" />
  </button>
  {open && <div className="visual-effect-menu" role="menu" aria-label="Visual effect">
   {modes.map((item, index) => <button key={item} ref={element => { items.current[index] = element; }} role="menuitemradio" aria-checked={item === mode} tabIndex={-1}
    onClick={() => { onChange(item); close(); }}>
    <span>{modeNames[item]}</span>{item === mode && <Check size={15} aria-hidden="true" />}
   </button>)}
  </div>}
 </div>;
}
/** The toolbar's visualizer control: the waveform half turns the visual on or off; the chevron half picks the effect and turns the visual on. */
export function VisualizerButton({ active, mode, onActiveChange, onModeChange }: { active: boolean; mode: VisualMode; onActiveChange: (value: boolean) => void; onModeChange: (mode: VisualMode) => void }) {
 return <div className={`visualizer-split ${active ? 'active' : ''}`}>
  <button className={`iconbtn ${active ? 'active' : ''}`} aria-label="Visualizer" title={active ? 'Hide visualizer' : 'Show visualizer'} aria-pressed={active} onClick={() => onActiveChange(!active)}><AudioLines size={22} /></button>
  <EffectMenu mode={mode} onChange={next => { onModeChange(next); if (!active) onActiveChange(true); }} />
 </div>;
}
const typing = (target: EventTarget | null) => target instanceof HTMLElement && !!target.closest('input,textarea,select,[contenteditable="true"]');

/** The visualizer drawn as Now Playing's backdrop, with a small dock: lyrics and fullscreen. The effect comes from the toolbar's picker. Colours mix randomly per song. */
export function VisualEffectsTab({ mode: chosen, lyrics = false, onLyricsChange, onToggleHidden }: { mode?: VisualMode; lyrics?: boolean; onLyricsChange?: (value: boolean) => void; onToggleHidden?: () => void }) {
 const [fullscreen, setFullscreen] = useState(false), [transitioning, setTransitioning] = useState(false), [displayError, setDisplayError] = useState<string | null>(null);
 const session = useRef<VisualFullscreenSession | null>(null), fullscreenButton = useRef<HTMLButtonElement>(null), mounted = useRef(true), restoreFocus = useRef(false);
 const host = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null), engine = useRef<VisualizerEngine | null>(null);
 const [saved] = useState(() => loadPreferences().mode), mode = chosen ?? saved;
 const preferences = useMemo<VisualPreferences>(() => ({ mode, lyrics }), [mode, lyrics]);
 const [status, setStatus] = useState<AnalysisStatus>('starting'), [fallback, setFallback] = useState(false);
 const [visible, setVisible] = useState(!document.hidden), [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

 async function closeFullscreen() {
  setTransitioning(true);
  try { await session.current?.close(); session.current = null; if (!mounted.current) return; host.current?.close(); host.current?.show(); restoreFocus.current = true; setFullscreen(false); }
  catch { if (mounted.current) setDisplayError('Could not exit fullscreen. Try Close again.'); }
  finally { if (mounted.current) setTransitioning(false); }
 }
 async function openFullscreen() {
  if (session.current) return; setDisplayError(null); setTransitioning(true);
  const current = new VisualFullscreenSession(); session.current = current;
  try { host.current?.close(); host.current?.showModal(); setFullscreen(true); await current.ready; }
  catch { if (mounted.current) { setDisplayError('Could not open fullscreen. Try again.'); await closeFullscreen(); } }
  finally { if (mounted.current) setTransitioning(false); }
 }
 const toggleFullscreen = useRef(() => {});
 useEffect(() => { toggleFullscreen.current = () => { if (transitioning) return; void (fullscreen ? closeFullscreen() : openFullscreen()); }; });
 useEffect(() => { if (!fullscreen && restoreFocus.current) { restoreFocus.current = false; fullscreenButton.current?.focus(); } }, [fullscreen]);
 useEffect(() => { mounted.current = true; return () => { mounted.current = false; void session.current?.close().catch(() => {}); }; }, []);
 useEffect(() => { if (!fullscreen || !native) return; let disposed = false; let unlisten: (() => void) | undefined; void listen<boolean>('native-fullscreen-changed', event => { if (!event.payload && !transitioning) void closeFullscreen(); }).then(stop => { if (disposed) stop(); else unlisten = stop; }).catch(() => {}); return () => { disposed = true; unlisten?.(); }; }, [fullscreen, transitioning]);

 // H hides everything but the visual; F toggles fullscreen. Space stays the app's play/pause shortcut.
 const hide = useRef(onToggleHidden);
 useEffect(() => { hide.current = onToggleHidden; });
 useEffect(() => {
  function key(event: KeyboardEvent) {
   if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
   // Another dialog (such as Add to playlist) owns the keyboard while it is open.
   if (document.querySelector('dialog[open]:not(.visual-effects)')) return;
   const name = event.key.toLowerCase();
   if (name === 'h') { event.preventDefault(); hide.current?.(); }
   else if (name === 'f') { event.preventDefault(); toggleFullscreen.current(); }
  }
  document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
 }, []);

 useEffect(() => { const media = window.matchMedia?.('(prefers-reduced-motion: reduce)'); const change = () => setReduced(media?.matches ?? false); media?.addEventListener('change', change); return () => media?.removeEventListener('change', change); }, []);
 useEffect(() => { const change = () => setVisible(!document.hidden); document.addEventListener('visibilitychange', change); return () => document.removeEventListener('visibilitychange', change); }, []);
 // One analyzer subscription and one engine while visible; mode and palette changes update it in place.
 const latest = useRef({ preferences, reduced });
 useEffect(() => { latest.current = { preferences, reduced }; engine.current?.update(preferences, reduced); }, [preferences, reduced]);
 useEffect(() => {
  if (!visible || !canvas.current) return;
  const stop = audioAnalyzer.subscribe(setStatus);
  try { engine.current = new VisualizerEngine(canvas.current, latest.current.preferences, latest.current.reduced, () => setFallback(true)); } catch { setFallback(true); }
  return () => { stop(); engine.current?.dispose(); engine.current = null; };
 }, [visible]);

 const statusLine = [fallback ? 'Visual effects need WebGL' : statusNames[status], reduced ? 'Reduced motion' : null].filter(Boolean).join(' · ');
 return <dialog open className={`visual-effects ${fullscreen ? 'visual-effects--fullscreen' : ''} ${lyrics ? 'visual-effects--lyrics' : ''}`} ref={host} role={fullscreen ? 'dialog' : 'region'} aria-modal={fullscreen ? true : undefined} aria-label={fullscreen ? 'Fullscreen visual effects' : 'Visual effects'} onCancel={event => { event.preventDefault(); void closeFullscreen(); }}>
  <div className="visual-stage" role="img" aria-label={`${modeNames[preferences.mode]} music visualization`}><canvas ref={canvas} aria-hidden="true" /></div>
  {displayError && <p className="visual-display-error" role="alert">{displayError}</p>}
  {fullscreen
   ? <div className="visual-display-actions"><button className="iconbtn" aria-label="Close fullscreen visual" title="Close fullscreen (F)" onClick={() => void closeFullscreen()}><X size={22} /></button></div>
   : <div className="visual-dock now-fade" role="group" aria-label="Visual controls">
    <button className="visual-lyrics" aria-pressed={lyrics} onClick={() => onLyricsChange?.(!lyrics)}>Lyrics</button>
    <button ref={fullscreenButton} className="iconbtn" aria-label="Fullscreen visual" title="Fullscreen (F)" disabled={transitioning} onClick={() => void openFullscreen()}><Maximize2 size={17} /></button>
    <span className={`visual-status ${statusLine ? "" : "visual-status--empty"}`} role="status">{statusLine}</span>
   </div>}
 </dialog>;
}
