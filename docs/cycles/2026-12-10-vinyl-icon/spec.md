# Vinyl icon

## Status
Complete in code; installed-app check pending.

## Problem and outcome
The user wants a more modern, music-related app icon in place of the "Pebble m" from `docs/cycles/2026-12-02-mimu-identity/`, and no purple. MiMu should show a vinyl record icon everywhere the app icon appears.

## Scope
- App icon: a white vinyl disc with faint grooves, a blue (`#4f9cff`) centre label and a dark spindle hole, on the existing dark macOS-style tile. Source `design/mimu-icon.svg`; every size in `src-tauri/icons/` is regenerated from it with `tauri icon`.
- macOS menu bar: a single-colour template of the same disc (`design/mimu-tray-template.svg` rendered to `src-tauri/icons/tray-template.png`), still set with `icon_as_template`.
- Web favicon `public/muse.svg`: the same vinyl tile.
- Excluded: the in-app `mimu.` brand mark, UI accent colours, the app name.

## Acceptance criteria
- `design/mimu-icon.svg`, `public/muse.svg` and the generated icons show the vinyl disc with a blue label; no purple remains in them.
- The menu bar template is black on transparent, so macOS tints it for light and dark menu bars.
- `make typecheck`, `make lint` and `npm run build` pass; `cargo check` passes in `src-tauri`.

## Decisions and open questions
- 2026-12-10: the user picked concept C (vinyl disc) with the Blue accent `#4f9cff` from a four-concept mockup, after rejecting purple.
- Tray template is square (80×80) because the disc is round; the old one was 98×80 for the m and dot.
