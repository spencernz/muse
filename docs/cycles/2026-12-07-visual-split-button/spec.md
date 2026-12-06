# Visualizer split button

## Status

implementing (manual UI inspection pending)

## Problem and outcome

The Now Playing screen has two visualizer controls in different places: an on/off waveform button at the bottom left of the toolbar, and an effect picker ("Rising mist ▾") in the floating dock at the top. Listeners should control the visualizer from one place: turn it on or off and choose its effect from the bottom-left toolbar.

## Scope

Included:

- Replace the bottom-left waveform toggle with a split button: the waveform half toggles the visualizer; a chevron half opens the effect menu.
- The effect menu opens upward from the toolbar and lists the five effects with the current one checked.
- Choosing an effect while the visualizer is off switches to that effect and turns the visualizer on.
- Remove the effect picker from the top dock. The dock keeps Lyrics, Fullscreen and the status text.

Excluded:

- New effects, new keyboard shortcuts, or changes to fullscreen, lyrics, idle fading or the empty (no track) Now Playing screen.

## Acceptance criteria

1. The toolbar's start group shows Adjust volume, Visualizer (toggle, `aria-pressed`) and a `Visual effect: <name>` menu button, in that order.
2. Clicking Visualizer still turns the visualizer on and off in one click.
3. The effect menu button opens a `menu` named "Visual effect" with five `menuitemradio` items; the current effect is checked and focused. Arrow keys, Home, End, Escape (focus returns to the button), Tab and an outside click behave as before.
4. Choosing an effect updates the visual in place without recreating the audio analysis or engine, saves it to `muse.visual-effects.v2`, and turns the visualizer on if it was off.
5. The top dock contains only Lyrics and Fullscreen buttons plus the status text.
6. The saved effect is restored on the next visit, whether the visualizer is on or off.
7. While the menu is open, the toolbar does not fade away when idle, and outside clicks only close the menu.

## Decisions and open questions

- The user chose the split-button design (2026-12-07) over a single menu button or a labelled pill.
- The effect choice moves from `VisualEffectsTab` to `NowPlayingScreen`, which passes `mode` down. `VisualEffectsTab` still falls back to the saved preference when no `mode` is given.
- The chevron button is icon-only with the effect name in its accessible label and tooltip.
