# Steps
- [x] Toolbar: volume and the visualizer button in `.now-toolbar-start`, equal side columns, and the button-order test updated.
- [x] Mockup with a live WebGL prototype, tuned in headless Chrome; the user approved it with "fewer options, centred lyrics".
- [x] Removed Spectrum, Wave, Retro and Fire: `effects.ts`, `gpu.ts`, `retro.ts`, the Butterchurn dependency, its install-time preset generator, licence copies and README credit, and the old effect tests.
- [x] New core in `src/visualizer/`: `types.ts`, `palettes.ts`, `preferences.ts` (v2 key), `shaders.ts` (from the mockup), `renderer.ts` (ping-pong FBO), `signals.ts` (smoothing, kick flux, monotonic flow phase), `render-quality.ts` (pixel ratio capped at 2, simulation at most 900 wide), and `engine.ts` (loop, adaptive quality, fallback without WebGL).
- [x] `src/ui/visual-effects.tsx`: the backdrop with a dock (modes, Lyrics, palettes, Fullscreen) and H/F keys. Fullscreen reuses the existing dialog promotion.
- [x] `src/ui/player.tsx`: the backdrop renders behind the page, with an idle hook, H hide, and a persisted Lyrics toggle.
- [x] CSS: `visual-effects.css` rewritten; visual-mode layout and fade appended to `now-playing.css`.
- [x] Tests: `modes.test.ts` (preferences, palettes, sizes, flow phase, kick, decay), `visual-effects.test.tsx` (modes, palettes, Lyrics, H, fullscreen with F, visibility), and `app.test.tsx` (backdrop, Lyrics class and storage, H, idle fade).
- [x] README updated.
- [x] Build and install. Review with real music: pending with the user.

# Validation
- `make typecheck`, `make lint`, `npx vitest run`.
- Installed app: each mode with real music, the palettes, Lyrics on and off, the idle fade, H, F and Escape, a small window, and reduced motion.

# Progress and decisions
- Shader constants were tuned in headless Chrome on SwiftShader. Strong gusts tore the semi-Lagrangian advection along lines through the gust centre and made rings on kicks. Gusts are now mostly kick-driven, noise-modulated and speed-capped, and the emitters drift away from the gust centre.
- The visual `<dialog>` uses `z-index: auto`, so the dock (z 3) stacks above the page content (z 1) while the canvas stays behind it.

# Results
- `make typecheck`: passed. `make lint`: passed. `npx vitest run`: 25 files, 139 tests passed.
- `npm run bundle`: passed. Installed to `/Applications/MiMu.app` and relaunched. The user has not yet reviewed it with real music.
- Review feedback (2026-12-02, real music): "barely see anything"; remove colour selection and mix colours randomly. Cause: dark palette colours plus weak real-music levels. Fix: random vivid per-song palette (`randomPalette`), audio auto-levelling in `VisualSignals`, a lighter bottom fade with no centre dimming, and emission at about 1.3 times the earlier values. Higher values washed the screen out in headless checks. Typecheck, lint and 140 tests passed.
- Review feedback (2026-12-02, small window): the dock now sits below the song info (top 96px, or 124px on macOS), left-aligned. The small cover is shown again in small windows, and the status pill moved into the dock so it never sits under the window buttons. "More dramatic": curl strength raised about 1.6x, kick gusts doubled (speed cap 3.0), mist jets about 1.6x, prism FFT ripple 0.06 to 0.14, prism scale breathes with bass, and the flow phase reacts more to bass, mids and kicks.
- Review feedback (2026-12-02): the user asked for more vibrant colours (reference: saturated swirls of distinct colours over black). Changes: random palettes at full saturation, one pure colour per fog layer instead of A/B blends, and a final 1.35x saturation boost. The user's prism screenshot showed concentric rings and olive mud, so the prism FFT ripple went 0.14 to 0.045 at lower frequency and the bass zoom 0.18 to 0.07. Two smoothstep calls with reversed edges (undefined in GLSL) were rewritten as `1 - smoothstep(lo, hi, x)`. Layout: the small-window dock is centred, and the small cover shows beside the title at every width. SwiftShader prism renders were inconsistent (black or speckled) between runs without code changes, while the user's real-GPU screenshots render correctly, so prism is verified on the installed app.
- Review feedback (2026-12-02, parity fix against approved mockup):
  - Fixed `shaders.ts`: added octave rotation to `fbm` (eliminates boxy streaks), added bounds masking to fog advection (eliminates border smearing), restored proper emitter strength + noise-warped `smokeTuft` emitters + `uInit` seed (fixes near-invisible mist eaten by 8-bit `-0.0024` decay and removes `fract()` teleport jump), removed harsh `exp(-m*3.5)` and `1.35x` post-saturation clipping in display pass, and fixed Kaleido Prism (removed center `smoothstep(0.2, 1.9, r)` dimming cutout, restored slow angular rotation with `uPhase`, lowered band frequency from `14.0` to smooth painterly silk ribbons, and wired `uMid`/`uHigh` into display shader).
  - Updated `renderer.ts` to seed initial fog on startup/resize/clear (`uInit`) and pass `uMid`/`uHigh` to `displayShader`.
  - Refined `palettes.ts` to harmonious vivid split-complementary 4-colour palettes without harsh RGB clashing, and tuned `engine.ts` (`FORCE`, `TRAILS`, `SMOOTHING`, gentle idle motion) to avoid double-smoothed sluggishness.
  - Verification: `make typecheck` passed, `make lint` passed, `npm test -- --run` passed (20 files, 140 tests). Pending real-music visual check in the rebuilt app.
- Review feedback (2026-12-02): the queue should join the visual. The visual `<dialog>` is now `position: sticky; top: 0; height: 100dvh; margin-bottom: -100dvh`, so it stays in view while the page scrolls. The queue scrolls over it on a dark translucent gradient, full width, without its divider line.
- Review feedback (2026-12-02): regular Now Playing should be full width like visual mode. `.now-main` and `.now-queue` lose their 1120 and 1240px caps and use the same `clamp(16px, 4vw, 48px)` side padding; the queue divider follows that padding.
- Review (2026-12-02, wide window): the full-width layout left the right side empty and stretched the bars, so content, seek bar and controls are now capped at 1400px and centred. The queue background stays full width, with rows aligned through a `--now-gutter` padding. The cover column goes up to 520px (and at most 56vh tall), the lyrics column up to 720px with 24/34px text from 1400px wide, and Favourite and Add sit right after the song details.
- User request: remove all button borders. A global `button { border-color: transparent !important }` in `metro.css`; transparent rather than removed, so sizes stay the same. Selected states keep their fills.
- Another agent, at the user's direction, tuned the shaders, palettes (split-complementary), engine constants (force 1.45, trails 0.78, smoothing 0.25) and idle motion, and added priming on first frame (`uInit`). Its two `pow()` calls use bases clamped to at least 0.02, which is safe.
- Code review (high) on `rounded-theme`; all 10 findings fixed:
  - The WebGL fallback now paints on its own 2D canvas.
  - Frames drop to about 12 per second while paused, idle or in reduced motion.
  - Render size is capped at about 4.1M pixels and 8192 per side, and the renderer uses the drawing-buffer size.
  - F and H are ignored while another dialog is open, on repeat, or once handled.
  - The "muse" leftovers (sidebar brand, placeholder covers) now read "mimu".
  - Focus-visible restores the dock and window actions while idle.
  - Palette and seed are kept per track across remounts.
  - Adaptive quality compares against the display's measured frame interval.
  - The player time shows elapsed time when duration is unknown.
  - The deb now `conflicts`/`replaces` `muse-player`.
- Two earlier review findings that applied here are also fixed: Escape now closes Now Playing while the inline visual is open, and the status live region always stays in the accessibility tree.
- Final checks: `make typecheck` and `make lint` passed; `npx vitest run`: 25 files, 141 tests passed.
- Regression (2026-12-02): after the visual became `position: sticky`, its dock stopped responding to clicks. Sticky creates a stacking context, so the dock (z 3 inside it) ended up below the page content (z 1), whose transparent layout boxes caught the clicks. Fix: `pointer-events: none` on `.now-main`, `.now-stage` and `.now-left` in visual mode, and `auto` on the song info, playback and lyrics. The idle and hidden states turn them off again, and focus restores them.
- User request (2026-12-04): a fourth mode, **Colour powder**, in the style of a colour run. Kicks (at most every 0.16 s; a soft throw every 1.5 s without music) throw powder up from the lower part of the screen. Each throw is released over about 0.45 s from a rising point, so it trails a plume, is lifted as a buoyant plume, churns into billows and then hangs, fading slower than smoke. Up to six throws are live (`PowderThrows` in `signals.ts`, `uBurst[6]`). The display adds a fine static grain and extra saturation. Earlier tries spread outwards from the throw point, which made flat discs and concentric rings in headless checks, so they were dropped. `renderer.ts` now advects for every mode except prism.
- User request (2026-12-04): a fifth mode, **Oil painting**, that paints the album cover in the impasto style of Lemo-Opuscar. The engine (`src/visualizer/impasto/`, MIT, LemoLab) is vendored with its licence; `painting.ts` builds a plate from the cover (7 colour regions, coarse-to-fine knife strokes) and draws it on its own WebGL2 canvas over the fog canvas, which is hidden. Square covers sit whole in the centre; the cover's outermost pixel columns are stretched and blurred out to the sides, which share the cover's region ids so no seam shows at the cover's edge (an earlier version gave the sides their own ids and left a visible gap line). Missing covers get a colour field seeded from title and artist. Kicks add knife strokes, peaks drop the light to a graze, quiet drains colour, and a new song is painted over the old one in a sweep. Without WebGL2 the mode shows the smoke.
