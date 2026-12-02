# Status
Implementing.

# Problem and outcome
The user wants the visualizer redesigned. All existing effects (Spectrum, Wave, Retro, Fire) are removed and replaced by the atmospheric WebGL visualizer described in their prompt (2026-12-02). When the visualizer is on, it fills the whole Now Playing page, and the title and controls float over it. The user approved the mockup at https://claude.ai/artifact/TbufJEVJsdLJwqqqWi16fZ, with two changes: keep options and settings minimal, and centre the lyrics.

# Scope
Included:
- Three modes:
  - **Swirling smoke**: fluid fog with curl-noise eddies driven by mids and highs, plus irregular gusts driven by bass and kicks from a drifting centre.
  - **Rising mist**: the 64 spectrum bands act as rising air jets along the bottom edge.
  - **Kaleido prism**: domain-warped FBM folded into 5, 6 or 7-way symmetry, with four colours. A monotonic, audio-accelerated flow phase means beats speed it up without ever reversing it.
- Fog uses a two-pass ping-pong FBO:
  - The advection pass runs at up to 900px wide, with one sharp bilinear lookup, decay of `max(x * decay - 0.0024, 0)`, local noise-warped emitters and asymptotic saturation.
  - The display pass uses 3-tone palette mapping, gradient ridge lighting and softness, all outside the feedback loop.
- No bars, rings or waveforms, and no beat flashes. Audio drives motion only, and empty areas fall back to deep midnight.
- Guardrails: devicePixelRatio capped at 2; micro-dither and vignette; `x * x` instead of `pow(x, 2.0)`; constant loop bounds; WebGL1 only.
- Audio comes from MiMu's own playback, through the existing native analyzer (64 bands, bass, mids, treble). The renderer adds its own smoothing, a kick-flux detector (`max(0, bass - slowBass * 1.05)`) and the flow phase. Motion continues gently when nothing is playing.
- Colours: every song gets a fresh random vivid tetradic mix of four colours, deep to bright, blended in over about a second. The user removed palette selection on 2026-12-02 after the dark Magic Aurora palette made the visual barely visible.
- Audio auto-levelling: each band is scaled by its recent peak (decaying over about 4 seconds), so quiet and loud songs both drive the visual. Kicks are detected on raw bass relative to the previous peak.
- Now Playing with the visualizer on:
  - The visual fills the page in place of the blurred cover, and the artwork square is hidden.
  - The title and the seek bar and toolbar float at the bottom, over a soft dark fade.
  - A dock at the top holds the three modes, a Lyrics toggle (off by default) and Fullscreen.
  - Lyrics, when on, are centred horizontally and vertically.
  - After 3 seconds without pointer or keyboard activity, the dock, title and controls fade out. Moving the pointer, focusing or pressing a key brings them back.
  - Keys: **H** hides or shows everything but the visual, **F** toggles fullscreen, and **Space** plays or pauses (the existing shortcut).
- The Now Playing toolbar puts volume and the visualizer button on the left, with equal side columns so the transport stays centred.

Excluded (user decision, "don't provide too many options or settings"):
- No settings panel, sliders, meters, randomize button or custom palette. Motion force, smoothing, flow, trails and softness are fixed tuned values.
- No demo synth, microphone or audio-file sources. Those belong to a standalone page, and MiMu visualizes what it plays.
- No glass dock (the user rejected glass earlier). The dock is a solid rounded pill.
- The Butterchurn dependency and its presets are removed with Retro.

# Acceptance criteria
- The visualizer offers exactly three modes and no colour or tuning controls. The mode and the Lyrics toggle persist per device (`muse.visual-effects.v2`). Older saved choices fall back to the defaults (Swirling smoke, lyrics off). Colours change on every song.
- Turning the visualizer on fills Now Playing with the visual. The artwork and blurred cover are hidden, and the title and controls stay usable on top.
- Lyrics are hidden by default. The Lyrics toggle shows them centred.
- The dock and controls fade after 3 seconds idle and return on pointer movement, focus or a key press. H hides and shows them. F opens and closes fullscreen.
- With reduced motion on, the visual moves slowly and audio barely drives it.
- Without WebGL, the page shows a calm palette gradient and the status "Visual effects need WebGL".
- `make typecheck`, `make lint` and `npm test` pass. Tests cover preferences, flow phase, kick flux, render size, the UI modes, palettes, the Lyrics toggle, and idle and H behaviour.

# Decisions and open questions
- Shader constants come from the mockup, tuned in headless Chrome on SwiftShader. They need final tuning against real music on the user's Mac.
