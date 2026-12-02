# Steps
- [x] Add radius tokens to `src/theme.css`.
- [x] `src/metro.css`: remove the global square reset. Round the slider track and thumb (thumb shows on hover, focus and drag), checkboxes and radio buttons. Give icon buttons a pill radius.
- [x] Replace each `border-radius: 0` in `styles.css`, `desktop.css`, `unified-layout.css`, `now-playing.css`, `settings.css`, `ai-playlists.css`, `background-player.css` and `visual-effects.css` with a token, keeping the documented exclusions square.
- [x] Find surfaces that relied on the global reset (rows, art, cards, chips) and give them tokens.
- [x] Pebble controls: player bar (`unified-layout.css`, `desktop.css`), Now Playing transport (`now-playing.css`) and mini player (`background-player.css`). Keep button boxes square so they stay circles at every breakpoint.
- [x] `Transport` in `src/ui/player.tsx`: wrap play/pause in a ring container when expanded, with a `PlayProgressRing` component that subscribes to position and duration.
- [x] Test for the progress ring.
- [x] Update `docs/ui-rules.md`.

# Validation
- `grep -n "border-radius: 0" src/*.css` lists only the exclusions.
- `npm test`, `make typecheck`, `make lint`.
- UI inspection in the dev build, Dark and Light, at normal width, 620px and 420px: home, library, album, Now Playing, settings, a dialog and the mini player. Check keyboard focus on the transport and sliders, and check reduced motion.

# Progress and decisions
- 2026-12-02: rebased onto the merged `now-playing-redesign` (main plus the user's Visual Effects controls) before implementing, so those controls are rounded too.
- Tokens live in `src/theme.css`. The global reset in `src/metro.css` is replaced by pill radii for text and icon buttons, plus a "Rounded surfaces" block for elements that relied on the reset (artwork frames, track and queue rows, settings groups, visual stage and panel). `.artwork` inherits its frame's radius, so covers clip cleanly at every size.
- Pebble controls live in a new `src/controls.css`, imported last so it settles the sizes set in `desktop.css`, `unified-layout.css` and `now-playing.css`. Every transport button box is square at every breakpoint.
- `Transport` wraps play/pause in `.play-ring` only when expanded. `PlayProgressRing` subscribes to position on its own, so the buttons do not re-render on every tick.
- Review feedback (2026-12-02): the settings appearance cards and "When closing the window" options were still square. A sweep for bordered or filled boxes without a radius also found the appearance previews, shortcut keys, the SSH fingerprint, the album info input, the skip link and plain form fields. All now use tokens. Plain fields get `--muse-radius-sm` through a zero-specificity `:where()` default, so class rules such as the pill search field still win.
- Mini player: `.transparent(true)` on the `mini-player` window in `desktop.rs`; `main.tsx` adds `mini-window` to `<html>` so the page background is transparent; `background-player.css` draws the 18px frame. `cargo check` passed. Checks after the change: typecheck, lint, 148 tests passed.
- Settings tabs keep their accent edge (left border, or bottom border at narrow widths) on a rounded row.

# Results
- `grep "border-radius: 0" src/*.css`: only `.app` (`styles.css`, `desktop.css`) and `.lyric-line` (`now-playing.css`) remain, as specified.
- `make typecheck`: passed. `make lint`: passed.
- `npx vitest run`: 24 files, 147 tests passed, including the new progress ring test.
- Release build installed as `/Applications/MiMu.app` together with the MiMu identity cycle. UI inspection: the user is reviewing the installed build; the agent did not inspect it.
- Review feedback (2026-12-02): opening an album from Your Library showed the cover's corner radius changing, which looked like a glitch. Cause: the flying clone is resized with a scale transform, which also scales its radius (12px reaches about 27px mid-flight), then the real hero appears at its own radius. Fix in `src/album-navigation.ts`: the clone starts at the source's computed radius divided by the start scale and animates to the target's radius divided by the end scale (elliptical for non-uniform scale), so the visible corners match at both ends. A new test covers it. `make typecheck`, `make lint` and 15 album-navigation tests passed.
