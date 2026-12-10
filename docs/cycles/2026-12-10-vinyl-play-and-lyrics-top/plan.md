# Steps
- [x] `src/ui/lyrics.tsx`: track whether the synced list is scrolled to the top and mark it with `data-at-top`.
- [x] `src/now-playing.css`: replace the 30% / 35% top padding with a small one; drop the top fade while `data-at-top`.
- [x] `src/ui/player.tsx`: give `Transport` a vinyl variant of the play button when `expanded`, with the cover label and an icon overlay.
- [x] `src/controls.css`: vinyl disc, label, spin animation (paused when not playing, none with reduced motion), icon reveal on hover and focus.
- [x] Tests: vinyl button state in `src/ui/app.test.tsx` or a focused test; lyrics top marker in `src/ui/lyrics.test.tsx`.

# Validation
- `npx vitest run` for affected tests; `make typecheck`; `make lint`.
- Desktop app at normal and narrow widths: lyrics at song start and mid-song, vinyl spin, hover and focus icon, paused state, keyboard focus ring.

# Progress and decisions

# Results
- Lyrics: top padding is now 12px (8px in small windows), so early lines start at the top and the centring scroll takes over once the current line passes the middle. `data-at-top` drops the top fade while the list is at the top.
- Vinyl button: `VinylPlayButton` in `src/ui/player.tsx`, used only inside Now Playing's progress ring. The player bar and mini player keep the lit round button.

# Results
- `make typecheck`: passed. `make lint`: passed. `npx vitest run`: 22 files, 158 tests passed (new tests: lyrics top marker, vinyl button state).
- `npm run desktop` exits at once while another MiMu runs (single instance), and the unbundled dev binary has no bundle ID for background capture, so inspection used `npm run bundle` and the built `MiMu.app`.
- Desktop inspection (built app, about 1180 and 1444 px wide): at 0:00 the first lyric sits at the top with no gap; at 0:17 "Turn around" is current at the top. The vinyl disc shows the cover label and turns while playing with no icon; the pointer over it shows pause; paused shows play over a still disc.
- Not inspected: a narrow window (under 600 px), keyboard focus on the vinyl button, and a later point in a song where the centring scroll takes over. Covered by CSS and unit tests only.
