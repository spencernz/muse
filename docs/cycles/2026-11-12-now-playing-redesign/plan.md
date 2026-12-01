# Steps
- [x] Remove Chalk Zoo: `types.ts` effects list, `preferences.ts` migration to wave, `effects.ts`, `engine.ts`, `render-quality.ts`, delete `chalk.ts`, `chalk.test.ts`, `artwork-textures.ts`, `public/visualizers/chalk-pals/`, README credit line; update affected tests.
- [x] Visual Effects tab (`src/ui/visual-effects.tsx`, `src/visual-effects.css`): compact effect buttons, colour swatch radiogroup, settings popover, status hidden when live, dimmed display actions.
- [x] Now Playing (`src/ui/player.tsx`, `src/now-playing.css`): 340px artwork column, Up next line, track caption on Visual Effects tab, 60px play button, hide playback block on Lyrics and Visual Effects tabs.
- [x] Update tests in `src/ui/visual-effects.test.tsx`, `src/ui/app.test.tsx`, `src/visualizer/*.test.ts`.

# Validation
- Vitest: visual-effects, app, visualizer tests.
- `make typecheck`, `make lint`.
- UI inspection at normal and narrow widths in the desktop app.

# Progress and decisions
- Chalk Zoo removed with its renderer, `artwork-textures.ts` (only used by Chalk Zoo), artwork assets and README credit. `render-quality` tests that used `chalk` as the high-detail mode now use `retro`.
- Colour swatches stay hidden for Retro, matching the earlier rule that hid the Colour select for Retro (butterchurn presets ignore the theme). Energy stays hidden for Retro inside the settings panel.
- Up next reads `playback.queue[index + 1]`; it is hidden while the title loads or when no next track exists.
- Lyrics and Visual Effects tabs no longer render the seek bar and toolbar. Space, arrow and modifier shortcuts in `src/playback-shortcuts.ts` still control playback.

- Review feedback: cover stays small but occupies the left half with padding. Grid is now two equal columns; the cover is centred at most 340px.

- Review feedback: large gap above the seek bar. The shared Lyrics/Visuals panel height (kept so tabs could not move the transport) no longer applies on Now Playing, because the transport is hidden on the other tabs.

- Review feedback: Lyrics was shorter than Now Playing, so the column shrank on switch. The seek bar and toolbar moved inside the Now Playing panel (hidden with it), and Lyrics/Visuals panels are absolutely positioned to fill the shared height so long lyrics cannot grow it.

- Review feedback: the title and artist caption under the cover now also shows on the Lyrics tab.

# Results
- `make typecheck`: passed.
- `make lint`: passed.
- `npx vitest run`: 23 files, 141 tests passed.
- `make typecheck` and `make lint` rerun before commit: passed.
- `npm run bundle`: release `Muse.app` (`local.muse.player`) built and installed to `/Applications/Muse.app` at the user's request.
- UI inspection in the desktop app at normal and narrow widths: not performed by the agent; the user is reviewing the installed build. Spec stays Implementing until that inspection is recorded.

# Merge with main (2026-12-02)
- `origin/main` shipped its own Now Playing redesign (`98fbdac`, `93950e0`, `1a56fa0`: lyrics beside artwork, visual toggle in the toolbar, small-window layout). At the user's choice, the merge keeps main's Now Playing layout and drops this cycle's tabbed layout, caption, Up next and wide visual mode.
- Kept from this cycle: the Visual Effects controls (quiet mode buttons, colour swatches, settings popover with Energy and Shuffle effects, fading corner actions, hidden "Live audio" status) and the Chalk Zoo to Wave migration.
- `make typecheck`, `make lint`: passed. `npx vitest run`: 24 files, 146 tests passed.
