# Steps
- [x] Confirm design direction with the user and preview the WebGL shader mockup across themes and idle state.
- [x] Switch cleanly to `main` (preserving unrelated `now-playing-redesign` working tree files in git stash) and align with MiMu's `AtmosphereRenderer` / `EffectMenu` architecture.
- [x] Add `src/visualizer/pads.ts` (`PadControllerState`) and Metal/ANGLE-safe `padsShader` in `src/visualizer/shaders.ts`.
- [x] Extend `AtmosphereRenderer` (`src/visualizer/renderer.ts`), `VisualizerEngine` (`src/visualizer/engine.ts`), `src/visualizer/types.ts`, and `src/ui/visual-effects.tsx` for `"pads"` (`MIDI pads`).
- [x] Add `src/visualizer/pads.test.ts` and update `src/visualizer/modes.test.ts` and `src/ui/visual-effects.test.tsx`.
- [x] Run `make typecheck`, `make lint`, `npm test`, and `npm run build` on `main`; verify real WebGL 1 shader compilation in headless Chrome.
- [x] Commit on `main` and rebuild the `MiMu.app` release bundle (`npm run bundle -- --bundles app`).

# Validation
- `src/visualizer/pads.test.ts`: verifies bass/mid/treble row mapping, transient press/flash/afterglow physics, pause decay, reduced-motion calm behavior, and `AtmosphereRenderer.drawPads` lazy linking, uniform upload, and disposal.
- `src/visualizer/modes.test.ts` & `src/ui/visual-effects.test.tsx`: verify 6 modes including `MIDI pads`, effect-menu keyboard/pointer selection, in-place switching without engine teardown, and `localStorage` persistence.
- Headless Chrome real WebGL 1 compilation check of `main`'s `vertexShader` + `padsShader`.
- `make typecheck`, `make lint`, `npm test`, `npm run build`, and `npm run bundle -- --bundles app`.

# Progress and decisions
- Workspace was initially on `now-playing-redesign` (9 commits behind `main`). Stashed the old working tree non-destructively (`wip-now-playing-redesign-before-main`) and checked out `main` (`b52efc7`) so the Pads visual integrates cleanly with MiMu's current atmospheric visualizer and split-button effect picker.
- Hardened `padsShader` to follow `main`'s Apple Metal/ANGLE WebGL 1 rules: strictly ascending `smoothstep(lo, hi, x)` edges, repeated squaring instead of `pow()`, constant loop bounds, and constant array indexing.

# Results
- `make typecheck`: passed (`tsc -b --pretty false`).
- `make lint`: passed (`eslint src vite.config.ts vitest.config.ts`).
- `npm test`: passed (22 test files, 155 tests passed).
- `npm run build`: passed (`dist/assets/index-DFBehhlP.js` 516.33 kB, `dist/assets/index-B3XZHGG7.css` 103.78 kB).
- Headless Chrome WebGL 1 verification of `main`'s `vertexShader` + `padsShader`: `OK err=0` with `getActiveUniform` mapping all 10 uniforms (`uRes`, `uTime`, `uMotion`, `uColA..D`, `uGlow[0]`, `uPress[0]`, `uFlash[0]`).
- `npm run bundle -- --bundles app`: passed (`src-tauri/target/release/bundle/macos/MiMu.app`, 19.30 MiB).
- Remaining limitation: live interactive audio playback inspection inside the native macOS window remains for the user on launch.
