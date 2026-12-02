# Status
Implementing.

# Problem and outcome
In a small window (700px wide or less), Now Playing's header sits under the macOS window buttons, which overlap the cover thumbnail. The lyrics are also too small and packed too tightly to read comfortably. The user asked for a redesign (screenshot, 2026-12-02).

In a small window the header should be clear of the window buttons, and the lyrics should be large, airy and easy to follow.

# Scope
Included (the layout for windows 700px wide or less only):
- macOS (`.app--mac`): the page starts 44px down, below the window buttons. The close button moves down to stay centred on the header row.
- 20px side padding. The playback bar still reaches both window edges.
- Lyrics: 22px lines at weight 600 with 14px vertical padding and 1.35 line height, and a 28px current line. More empty space above and below so the current line sits a little above centre. Plain lyrics are 20px with 1.8 line height.

- Player bar in small windows (user screenshot, 2026-12-02: a lone total time, the seek bar far below, uneven rows). There are two rows: cover, title and controls; then the seek bar with elapsed and total times, and volume, output and queue under the controls. At 460px and below, the controls, seek bar and side controls each take a full-width centred row. Wide windows are unchanged and keep the total time beside the volume.
- Seek bar on the player's top edge (user request, 2026-12-02, every window size): the player bar's seek bar replaces its top border, as a 3px edge-to-edge line that grows to 5px with the round thumb on hover, focus or drag. The seek bar has no labels. One "elapsed / total" label (for example `1:30 / 3:00`) sits beside the volume. In small windows the second row is that label on the left with volume, output and queue on the right. This replaces the two-row seek layout above.
- Sidebar selection (user request): the selected or hovered item is a pill-shaped background inset from the sidebar edges, with no accent bar. When the sidebar collapses to icons (1000px and below), it is a rounded square.

Excluded: the visualizer view and the playback controls' design.

# Acceptance criteria
- At 620px wide on macOS, the window buttons do not overlap the thumbnail, title or close button.
- The lyrics show fewer, larger lines with clear gaps, and the current line stands out.
- The playback bar still spans the window and sticks to the bottom.
- Player bar: the seek bar is the top edge line and still seeks by mouse and keyboard. The bar shows `elapsed / total` beside the volume. There is no separate seek row.
- The sidebar's selected item is a pill (wide) or a rounded square (collapsed), inset from the edges.
- `make typecheck`, `make lint` and `npm test` pass.

# Decisions and open questions
- Sizes are my call, checked against the user's screenshot (about 1250px at 2x, so roughly 625 CSS px).
