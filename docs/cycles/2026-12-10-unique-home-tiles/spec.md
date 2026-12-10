# Unique Home tiles

## Status
complete (push animation checked in the browser preview; native look left to the user)

## Problem and outcome
In Home → Edit tiles, the add buttons (`+ favourites`, `+ shuffle`, `+ playlists`, `+ recently added`, `+ collection`, `+ recent`) stay active after their tile is on Home, so one click too many adds a second copy. A user's Home ended up with four identical "recent" album tiles. Each tile should appear on Home at most once, and existing duplicates should go away.

## Scope
Included:
- A tile's identity: built-in kinds (`recent`, `favourites`, `shuffle`, `playlists`, `added`, `collection`) by kind; pinned albums and artists (`album`/`artist` with a target) by kind and target. Untargeted `album` tiles are the default "suggested album" slots, each showing a different recent album by position; they are not addable from the editor and keep their own identity (their id).
- Edit mode hides the add button of a built-in tile that is already on Home. Removing that tile brings the button back. When every built-in tile is on Home, the editor says so instead of showing an empty row.
- Pinning from an album or artist page already toggles (Pin / Unpin); saving tiles now also drops duplicates, so a double click or a stale view cannot store a second copy.
- Loading the library drops duplicate tiles, keeping the first occurrence, and saves the cleaned layout.

- Drag to rearrange works in the desktop app: the drag uses pointer events instead of HTML drag and drop, the dragged tile shows where it will land while you drag, and releasing saves the order. The arrow buttons stay as the keyboard path.
- Colour wash tiles (user chose option B of the mockup, "based on the cover", showing the cover immersively): every tile without its own album art (favourites, shuffle, playlists, recently added, collection, artist without a cover) gets an album cover from the library. The cover fills the tile and fades into a solid colour taken from that cover; the icon and label sit on the colour. Wide tiles fade from the right, square tiles from the top. Album tiles keep their full cover, with the caption fading into the cover's colour.

Excluded:
- Changes to the Rust tile model, default tiles, or sizes.

- Tile size in edit mode is picked with three icon buttons (small 1×1, wide 2×1, big 2×2) instead of a dropdown, at the user's request. The buttons draw the shape, carry the size name as label and tooltip, and show the current size as pressed.
- Rotating covers (user request): favourites, shuffle, playlists, recently added and collection cycle through album covers on a timer, so a large library shows more of itself. One tile changes at a time (every 6 seconds, tiles take turns). The new cover pushes the old one out: it slides in from one side while the old cover slides out the opposite side, in a direction (up, down, left or right) that changes from one swap to the next. The swap starts once the new cover has loaded. Recently added cycles through the 12 newest added albums; the others through the whole library. Album, recent and artist tiles keep their own art. Rotation pauses in edit mode, while the window is hidden, and when the system asks for reduced motion.

- On hover or keyboard focus, a wash tile shows a full-width band of a darkened wash colour across its bottom, behind the label (user request: full width, not a chip around the text). Album tiles (recently played, pinned albums) show their hover caption on the same band.

- Pinned albums and artists leave the tile grid (user request, mockup option A): Home shows a standalone "Pinned" row above the tiles, newest pin first. Albums show as square covers with title and artist, artists as round portraits with "Artist" (the artist photo the artist page saves, when artist info is on in Settings; else an album cover of theirs, else the name); clicking opens the album or artist page. The row scrolls sideways when full and is hidden when nothing is pinned. In Edit tiles each pin has an Unpin button. Pins are still stored in the saved tile list (targeted `album`/`artist` entries), so storage and the Pin/Unpin buttons on album and artist pages are unchanged; new pins are stored first. The old "Your pinned collection is saved on this device." note is removed (user request).

## Acceptance criteria
- In edit mode, the add buttons list only built-in tiles not on Home; adding one hides its button.
- Removing a built-in tile shows its add button again.
- With all six built-in tiles on Home, the editor shows "Every tile is on Home." and no add buttons.
- Saving a tile list with duplicates stores only the first of each (by identity above); two untargeted `album` slots both stay.
- A library loaded with duplicate tiles shows each tile once, and the cleaned list is saved back once.
- Album page Pin on an already pinned album unpins it and never adds a second tile (existing behavior, now also guarded on save).

- In edit mode, dragging a tile with the mouse moves it live and saves the new order on release; a plain click saves nothing; dragging from the size menu or buttons does not start a drag.
- With albums in the library, each built-in tile shows a cover and a matching colour; different tiles use different albums while the library has enough; `recently added` uses the newest added album; with no albums the tiles keep the plain grey look.
- With more albums than tiles, a built-in tile shows a different cover after its turn comes round, tiles still show different covers from each other where the library allows, and only one tile changes per step.
- With reduced motion on, in edit mode, or with the window hidden, covers stay still.
- Tile text stays readable on the wash in Light and Dark.

## Decisions and open questions
- Hide rather than disable the add buttons: the editor's note already explains the buttons, a disabled chip with a reason adds noise.
- The cleanup lives in the frontend store (`refresh` and `saveTiles`) so it is covered by Vitest; the Rust side stores whatever the frontend sends.
- Drag cause: the tile is mostly a `<button>` with a cover `<img>`; WebKit (the macOS webview) does not start an HTML drag from a button, and the image starts its own native drag. Pointer events avoid both. Not reproduced in the native app because the installed MiMu.app was running.
- Covers for built-in tiles are picked from the library, not from the tile's own content (for example liked songs), because the library model has album covers but no per-tile cover lists. Covers are picked by tile kind, not position, so tiles keep their colour across loads and reorders. The wash is half the cover's accent colour over near-black, which keeps white labels at about 6:1 contrast or better; the darker atmosphere surface colour made the fade look muddy against bright covers.
