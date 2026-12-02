# Status
Implementing.

# Problem and outcome
Muse uses a hard-edged Metro look: every element is forced square (`src/metro.css` resets `border-radius: 0` on `*`, and about 40 rules repeat it). The user is tired of it and finds the playback controls flat, with "no soul".

Muse should use rounded geometry throughout. Anything drawn as a square or rectangle (buttons, inputs, tiles, covers, cards, dialogs, sliders) gets rounded corners or a full pill/circle shape. The playback controls get the "Pebble" design the user chose from a mockup.

# Scope
Included:
- Radius tokens in `src/theme.css`, used everywhere instead of literal values:
  - `--muse-radius-xs` 4px: checkboxes, small selects.
  - `--muse-radius-sm` 8px: list thumbnails, nav and settings rows, inputs, selects.
  - `--muse-radius-md` 12px: tiles, covers, playlist cards, notices, empty states, Now Playing artwork.
  - `--muse-radius-lg` 16px: dialogs and popover panels.
  - `--muse-radius-pill` 999px: text buttons (primary, secondary, top buttons, pills, search) and icon buttons.
- The global `border-radius: 0` reset in `src/metro.css` is removed. Every explicit `border-radius: 0` is replaced with a token, except where square is still right (below).
- Sliders (`input[type="range"]`): rounded track; round thumb that shows on hover, keyboard focus and drag, and stays hidden at rest.
- Checkboxes get `--muse-radius-xs`; radio buttons become circles.
- Playback controls, "Pebble" design (player bar, Now Playing, mini player):
  - Shuffle, previous, next and repeat are circular icon buttons. They stay quiet at rest and show a soft circular fill on hover.
  - When shuffle or repeat is on, the button shows a filled circle of the accent colour (about 28% strength) with the icon in the accent colour.
  - Play/pause is a circle in the accent colour, lit from above (radial gradient, top inner highlight, soft accent-tinted shadow). It grows slightly on hover and shrinks slightly when pressed.
  - In Now Playing, a thin ring around play/pause shows track progress. The ring is decorative and hidden from assistive technology.
- `docs/ui-rules.md` names rounded geometry as the baseline in place of the Metro square geometry.

- Mini player (user request, 2026-12-02): the window has rounded corners (18px) with a faint edge. Its cover is rounder. Previous and next are filled like the main transport. The dot in the "mimu." brand takes the album colour. A thin decorative progress line runs along the bottom edge. To draw rounded corners the mini window is transparent, which on macOS needs Tauri's `macOSPrivateApi` (`tauri.conf.json` and the `macos-private-api` crate feature). That is fine for a local app but would block a Mac App Store release.

- Buttons draw no borders (user request, 2026-12-02). Fill, colour and focus rings show state.

Excluded:
- These stay square: the app window shell (`.app`), lyric lines (text), Now Playing's underline tabs, and full-bleed backgrounds.
- No new setting. Rounded replaces Metro; there is no Square/Rounded toggle (user decision).
- No glass or blur effects (user decision, 2026-12-02).
- Metro's underline-on-hover for text buttons, typography, colours and layout are unchanged.

# Acceptance criteria
- No element outside the exclusions draws square corners in Dark or Light: the shell, home tiles, library lists, album pages, playlists, Now Playing, the mini player, settings, the SSH screens and dialogs.
- `grep "border-radius: 0" src` matches only the excluded elements listed above.
- Player bar and Now Playing: shuffle, previous, next and repeat are circles. Active shuffle and repeat show a filled accent circle. Play/pause is a lit accent circle. Hover and press states work, and keyboard focus shows a visible ring that follows the round shape.
- Now Playing: a ring around play/pause fills as the track plays. It is absent when there is no track and has `aria-hidden="true"`.
- Slider thumbs are hidden at rest and visible on hover, keyboard focus and drag. Seek and volume still work by mouse and keyboard.
- At narrow widths (620px and 420px), round buttons stay circular and nothing overflows horizontally.
- With reduced motion on, controls show no scale or transition animation.
- `make typecheck`, `make lint` and `npm test` pass. A new test covers the progress ring.

# Decisions and open questions
- 2026-12-02: the user asked for a theme that rounds every square or rectangular shape, then chose design **B "Pebble"** from the mockup (https://claude.ai/artifact/UMDdLTMRDe3GG7wEcYbJJs), with active toggles drawn as a filled accent circle as in design C.
- 2026-12-02: the user rejected glass. They approved a whole-app rounded theme that replaces Metro, with no toggle.
- Approaches considered:
  1. Controls only: quick, but leaves round controls inside a square app.
  2. Whole app, replacing Metro (chosen): one look, nothing extra to keep working.
  3. Whole app plus a Square/Rounded setting: keeps Metro, but every surface has to be maintained in both shapes.
- Built on `origin/main` (branch `rounded-theme`), because main holds the Light/Dark theme tokens. The `now-playing-redesign` branch and its uncommitted work are untouched.
- Radius values are my call, chosen to match the mockup.
- Departure from the Metro prototype baseline: recorded here and in `docs/ui-rules.md`.
