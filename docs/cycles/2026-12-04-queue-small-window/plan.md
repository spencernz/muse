# Plan

## Steps

- [x] `now-playing.css`: `.now-queue` at least `100dvh`, as a column; its list grows to fill the rest (`flex: 1`), replacing the fixed 310px height there.
- [x] macOS: extra top padding on `.now-queue` so the header clears the window buttons.
- [x] `desktop.css`: fixed-width, right-aligned, tabular position number in `.queue-track`.
- [x] Visual mode: darker, earlier queue layer.
- [x] `visual-effects.tsx`: replace the mode button group with a menu button (`aria-haspopup="menu"`, `menuitemradio` items) with keyboard and outside-click handling; add a `visual-effects--lyrics` class.
- [x] `visual-effects.css`: menu styles, Light dock and menu, lyrics dimming layer; drop the old per-mode button rules.
- [x] Update `visual-effects.test.tsx` for the menu.
- [x] `player.tsx`: `useQueueAtTop` sets `now-page--queue` when the queue is within 120px of the window top; CSS hides `.window-actions` then.
- [x] Visual mode: a 200px gradient (`::after`) above the queue's dark layer.
- [x] `player.tsx`: `usePageScroll` also sets `now-page--scrolled` past 24px; CSS fades the dock out.

## Validation

- `make typecheck`, `make lint`, `npx vitest run`.
- Build and install; open the queue from Now Playing in a small window with the visualizer on, and in a normal window.

## Progress and decisions

- User reports during the cycle: close button over Clear queue; hard edge at the top of the queue layer; dropdown not clickable with lyrics on and in narrow windows; hard edge under the narrow control bar. All handled in this cycle.
- Dock blocking: the visual is its own stacking layer below the page, so the dock cannot be raised above page content. Instead, the narrow song-info gap is a margin (not padding), the lyrics box passes clicks except on its buttons, and while the menu is open nothing in `.now-main` takes clicks.
- Narrow control bar: it has no fill over the visual; the queue's 200px fade already sits behind it, and a second fill doubled the darkness into an edge.

## Results

- `make typecheck`: passed. `make lint`: passed. `npx vitest run`: 149 passed.
- Built with `npm run bundle` and installed to `/Applications/MiMu.app`.
- Inspected in the app at a normal width: the dock shows effect, Lyrics and Fullscreen; with lyrics on, the lyrics sit below the dock. The user's own narrow-window screenshots drove the queue and control-bar fixes.
- Not inspected by me: opening the effect menu in the app (the background-control tool refuses pop-up menus) and the narrow window after the last fixes. Light appearance of the dock not inspected.
