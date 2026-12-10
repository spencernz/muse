# Vinyl play button and top-aligned lyrics

## Status
Complete; narrow-window check pending.

## Problem and outcome
On Now Playing, synced lyrics start a third of the way down with a large empty gap above them, and the play button is a plain lit circle. The user wants the lyrics to start at the top at the beginning of a song, and the play button to look like a spinning vinyl record that matches the new vinyl app icon (`docs/cycles/2026-12-10-vinyl-icon/`).

## Scope
- Synced lyrics on Now Playing (normal and small windows): no large empty space above the first line. Early lines sit at the top; once the current line reaches the middle, the list scrolls to keep it centred as before. The top fade is dropped while the list is scrolled to the top, so the first line is not dimmed.
- Now Playing play button: a dark grooved vinyl disc, with the track's cover as its centre label (accent colour when there is no cover). It spins while playing and stops where it is when paused. While playing, no icon shows until hover or keyboard focus, which reveals a pause icon. While paused, a play icon always shows. The progress ring stays.
- Reduced motion: the disc does not spin.
- Excluded: the player bar and mini player play buttons, plain (unsynced) lyrics.

## Acceptance criteria
- At the start of a song with synced lyrics, the first line sits near the top of the lyrics area, not a third of the way down.
- Later in the song, the current line is still centred.
- Now Playing's play button shows a vinyl disc with the cover label; it rotates while playing and is still when paused.
- Playing: pause icon appears on hover and on keyboard focus, hidden otherwise. Paused: play icon visible.
- The button keeps the "Play"/"Pause" accessible name, visible focus, and works with no track (disabled).
- With reduced motion, the disc does not rotate.

## Decisions and open questions
- 2026-12-10: the user asked for both changes with screenshots. Using the cover as the label is my call: it makes the spin visible and ties the disc to the track.
