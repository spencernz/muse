# Lyrics fade above the playback bar

## Status

complete

## Problem and outcome

In a small Now Playing window, lyrics scroll under the sticky playback bar. The bar's gradient was still transparent where the seek bar sits, so a lyric line showed through the progress bar. Lyrics should fade out before they reach the seek bar.

## Scope

Small-window (max-width media block) Now Playing playback bar only. The visualizer layout and wide windows are unchanged.

## Acceptance criteria

1. In a small window with lyrics, no lyric text is readable behind the seek bar or times.
2. Lyrics fade out over about 72px above the seek bar.
3. With the visualizer on, no extra fade is drawn over the visual.

## Decisions and open questions

- The bar background is 88% opaque at its top edge and opaque from 40px down; a `::before` fade extends 72px above it, only when the visualizer is off.
