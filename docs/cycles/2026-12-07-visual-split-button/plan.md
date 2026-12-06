# Plan

## Steps

- [x] `src/ui/visual-effects.tsx`: export `EffectMenu` and a `VisualizerButton` split control; `VisualEffectsTab` takes a `mode` prop and drops the picker from its dock.
- [x] `src/ui/player.tsx`: hold the visual mode in `NowPlayingScreen`, save it, render `VisualizerButton` in `NowPlayingToolbar`, pass `mode` to `VisualEffectsTab`.
- [x] CSS: split-button styling, menu opening upward from the toolbar, light theme, pointer-events and idle-fade rules for the open menu.
- [x] Tests: update `visual-effects.test.tsx` and `app.test.tsx` for the new layout and behaviour.

## Validation

- Criteria 1–2, 4, 6: `app.test.tsx` toolbar order, toggle, choose effect while off.
- Criteria 3–5: `visual-effects.test.tsx` menu keyboard behaviour, dock buttons, no engine recreation.
- Criterion 7: CSS review and manual inspection in the desktop app.
- `make typecheck`, `make lint`, `npx vitest run src/ui/visual-effects.test.tsx src/ui/app.test.tsx`.

## Progress and decisions

- All four steps done. `NowPlayingScreen` owns the effect choice and saves it with the lyrics flag in `muse.visual-effects.v2`; `VisualEffectsTab` derives its preferences from the `mode` prop and updates the engine in place.
- The menu anchors to the whole split button and opens upward (`bottom: calc(100% + 12px)`). The page-wide click shield for the open menu now exempts the picker, because the menu lives inside `.now-main`. The toolbar stays visible while the menu is open, even when idle.

## Results

- `npx vitest run src/ui/visual-effects.test.tsx src/ui/app.test.tsx`: passed (48 tests).
- `npx vitest run`: passed (21 files, 150 tests).
- `make typecheck`: passed.
- `make lint`: passed.
- Rebuilt and installed to `/Applications/MiMu.app` with `npm run bundle -- --bundles app`.
- Not run: manual inspection in the desktop app at normal and narrow widths (menu placement, light theme, idle fade). Criterion 7 is checked only by CSS review so far.
