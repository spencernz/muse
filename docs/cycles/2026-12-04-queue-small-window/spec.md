# Queue in small windows and the visual dock

**Status:** implementing

## Problem and outcome

In a small window with the visualizer on, opening the queue from Now Playing left a band of the visual above the queue, because the queue was shorter than the window and the page could not scroll it to the top. The queue list was a fixed 310px box, so it cut the last visible row in half. Queue numbers had no fixed width, so titles started at different positions on rows 1–9 and 10+. The user should see a tidy queue that fills the window.

## Scope

- Now Playing's queue (the `.now-queue` region) in every window size, visualizer on or off.
- The visual dock on Now Playing (user request, 2026-12-04): the five effect buttons become one dropdown, so the dock shows three controls: effect, Lyrics and fullscreen. In Light the dock and its menu use a light surface. With lyrics on, the visual is dimmed a little so the lines read clearly.
- Excluded: the queue's behaviour (jump, move, remove, clear) and the mini-player.

## Acceptance criteria

- Opening the queue from Now Playing brings it to the top of the window with no band of the page above it, in a small window.
- The queue list fills the window height below its header, so rows are not cut by a short fixed box.
- Track titles line up on every row, whatever the number of digits in the position.
- On macOS the queue header clears the window buttons.
- Over the visualizer, rows stay readable on a dark layer.
- When the queue reaches the top of the window, the close (X) button hides so it no longer covers Clear queue; it returns when the queue scrolls back down.
- Over the visualizer, the queue's dark layer fades in over about 200px above the queue instead of starting at a hard edge.
- In small windows over the visual, the control bar fades in from clear and meets the queue without a hard edge.
- Once Now Playing scrolls more than 24px, the visual dock fades out and stops taking clicks; it returns at the top, or when keyboard focus moves into it (user request).
- The dock shows exactly three buttons: the current effect with a chevron, Lyrics and Fullscreen.
- The effect button opens a menu of the five effects with the current one checked; choosing one switches the effect, closes the menu and returns focus to the button. Escape, Tab and a click outside close it. Arrow keys, Home and End move between effects.
- The effect button and every menu item can be clicked with lyrics on and in narrow windows (user report: blocked by the lyrics box and by the song-info row's padding).
- In Light the dock and menu have a light surface with dark text; in Dark they stay dark.
- With lyrics on, the visual behind them is dimmed by a dark layer; with lyrics off it is not.

## Decisions and open questions

- The queue region is at least one window tall, so revealing it always places it at the top.
- The effect button shows the current effect's name rather than a generic "Options" label, so the choice is visible without opening it; its accessible name is "Visual effect: <name>".
- Now Playing itself stays dark in Light (existing rule in `theme.css`); only the dock and menu follow the theme.
- Position numbers use tabular figures in a fixed-width column of 3ch (up to 999 before widening).
