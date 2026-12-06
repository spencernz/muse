# Status
Complete.

# Problem and outcome
Listeners using MiMu's visualizer want a WebGL MIDI pad controller visual that reacts tactically to playing music. Adding a `MIDI pads` (`pads`) mode lets users select a flat top-down minimal glowing 4×4 MIDI pad grid from the visualizer effect menu, rendered in WebGL with tactile beat and frequency hits, press depression, LED afterglow, and MiMu's song-adaptive 4-colour palette.

# Scope
Included:
- Add `"pads"` (`MIDI pads`) to MiMu's visualizer modes (`smoke`, `mist`, `prism`, `powder`, `paint`, `pads`) and expose it in the toolbar effect menu (`VisualizerButton` / `EffectMenu`).
- Implement an allocation-free 4×4 `PadControllerState` (`src/visualizer/pads.ts`) mapping the 64-band live spectrum, bass/mids/treble energies, and transient/onset signals into tactile pad press depression, hot strike flash, and smooth LED afterglow decay (with pause decay and calm reduced-motion mode).
- Add a Metal/ANGLE-safe WebGL 1 fragment shader (`padsShader` in `src/visualizer/shaders.ts`) rendering a flat top-down minimal glowing 4×4 silicone pad grid (recessed dark wells, beveled silicone caps, press depth shading, perimeter light-pipes, subsurface LED diffuser, and seamless 16-pad halo bleed) driven by the active song's 4-colour palette.
- Extend `AtmosphereRenderer` (`src/visualizer/renderer.ts`) with lazy Pads shader linking, uniform upload, and clean disposal, and wire it into `VisualizerEngine` (`src/visualizer/engine.ts`).
- Add unit and UI regression tests covering pad physics, reduced motion, pause decay, WebGL rendering/cleanup, mode persistence, and effect-menu selection.
- Commit cleanly on `main` and rebuild the macOS `MiMu.app` bundle.

Excluded:
- Hardware chassis, knobs, or 3D tilted perspective (user chose a minimal flat top-down glowing pad grid).
- Interactive MIDI I/O or audio synthesis.
- Rust/native audio pipeline changes (existing 64-band spectrum and transient/onset frames already drive the visual).

# Acceptance criteria
- `MIDI pads` appears as the 6th option in the visualizer effect menu (`Swirling smoke`, `Rising mist`, `Kaleido prism`, `Colour powder`, `Oil painting`, `MIDI pads`), persists in `localStorage` (`muse.visual-effects.v2`), and switches in place without recreating the audio analyzer or WebGL engine.
- Selecting `MIDI pads` renders a flat top-down 4×4 minimal glowing pad grid in WebGL using the active song's 4-colour palette (`uColA`..`uColD`), with bass mapped to the bottom row through treble on the top row.
- Live audio signals trigger tactile press depression, crisp flash, and smooth afterglow decay; pausing or idle playback decays smoothly back to a calm resting pad grid.
- Reduced motion disables sharp transient flashes and press bounce while keeping gentle low-motion pad glow.
- WebGL shader follows MiMu's strict Metal/ANGLE rules (constant loop bounds, ascending `smoothstep` edges, no `pow()` calls, constant array indexing) and compiles cleanly in real WebGL 1.
- `make typecheck`, `make lint`, `npm test`, `npm run build`, and `npm run bundle -- --bundles app` pass on `main`.

# Decisions and open questions
- User confirmed: minimal glowing pad grid (no chassis/knobs), flat top-down view, tactile beat & frequency hits with press + glow + afterglow, added as a new mode, merged to `main` and rebuilt.
- Naming: `MIDI pads` aligns with MiMu's two-word effect names (`Swirling smoke`, `Rising mist`, `Kaleido prism`, `Colour powder`, `Oil painting`).
- Colour mapping: each of the 4 rows maps across MiMu's 4-colour song palette (`uColA` → `uColB` → `uColC` → `uColD`), keeping every track cohesive with the rest of MiMu's visualizers.
