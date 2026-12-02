# Steps
- [x] `src/now-playing.css`, inside `@media (max-width: 700px)`: clear the macOS window buttons, move the close button, widen the side padding, and enlarge and space out the lyrics.
- [x] `src/ui/player.tsx`: the player bar's `SeekBar` gets `showTime`. `src/unified-layout.css`: hide those times in wide windows; at 700px and below, turn `.player` into a grid (`.player-main` uses `display: contents`) with two rows; at 460px and below, use four stacked rows.
- [x] Seek bar on the top edge: `.player > .seek-control` is absolutely positioned over the top edge (the border is removed), with a 3px track that grows to 5px. A `PlaybackTime` component in `player.tsx` replaces the lone total time with `elapsed / total`. A test covers the label.
- [x] `src/unified-layout.css`: sidebar items get a pill radius and no inset accent bar; collapsed items get `--muse-radius-md`; `.nav` and `.settings-button` lose the negative margins.
- [x] Build and install MiMu for the user to review.

# Validation
- `make typecheck`, `make lint`, `npx vitest run`.
- User review in the installed app at a small window size; the agent cannot drive the native window.

# Progress and decisions

# Results
- `make typecheck`, `make lint`: passed. `npx vitest run`: 24 files, 147 tests passed.
- Edge seek bar: `make typecheck`, `make lint` passed; `npx vitest run` 148 tests passed.
- `npm run bundle` (earlier build): passed. Installed to `/Applications/MiMu.app` (12:25 build) and relaunched. The user is reviewing it at small sizes.
