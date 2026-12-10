# Steps
- [x] Draw the vinyl icon as `design/mimu-icon.svg`, the tray template as `design/mimu-tray-template.svg`, and the favicon as `public/muse.svg`.
- [x] Render the icon to 1024px and the tray template to 80×80 with headless Chrome.
- [x] Run `npx tauri icon` on the 1024px render; copy the tray render to `src-tauri/icons/tray-template.png`.
- [x] Update the tray comment in `src-tauri/src/desktop.rs`.

# Validation
- Look at the 1024px render, a small size (32×32) and the tray template.
- `make typecheck`, `make lint`, `npm run build`, `cargo check` in `src-tauri`.
- Installed app: the user checks the Dock, Finder and menu bar after `npm run bundle`.

# Progress and decisions

# Results
- Rendered with headless Chrome (`--default-background-color=00000000`) from the SVGs: 1024×1024 icon and 80×80 tray template. `npx tauri icon` regenerated every desktop, iOS and Android size.
- The favicon `public/muse.svg` had still been the pre-MiMu m; it is now the vinyl tile too.

# Results
- `make typecheck`: passed. `make lint`: passed. `npm run build`: passed. `cargo check` in `src-tauri`: passed (only the existing `block v0.1.6` future-incompat warning).
- Checked the 1024px render, `src-tauri/icons/32x32.png` and the tray template by eye.
- Not done: `npm run bundle` and reinstalling `MiMu.app`, so the Dock, Finder and menu bar icons are not yet checked in the installed app.
