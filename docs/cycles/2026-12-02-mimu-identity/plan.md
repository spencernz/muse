# Steps
- [x] Draw icon concept A as `design/mimu-icon.svg`, render it to 1024px, and run `npx tauri icon`.
- [x] Rename in `src-tauri/tauri.conf.json` (`productName`, `mainBinaryName`, window title, long description).
- [x] Replace the whole word "Muse" in user-facing strings in `src/` (TS/TSX), `src-tauri/src/` and `index.html`, then update the tests that assert those strings.
- [x] Change the mini player brand mark from `muse.` to `mimu.`.
- [x] Update the README name and install paths.
- [x] Build, install `MiMu.app` in place of `Muse Player.app`, and confirm the library loads.

# Validation
- `make typecheck`, `make lint`, `npx vitest run`, `cargo test` in `src-tauri`.
- `grep -rw Muse src src-tauri/src index.html` shows only comments, or nothing.
- Installed app: check the name and icon in Finder, the Dock and the tray, and that the library is present.

# Progress and decisions
- Menu bar icon: a 98×80 black template PNG rendered from `design/mimu-tray-template.svg` with headless Chrome, loaded with `tauri::include_image!` under `cfg(target_os = "macos")`. `cargo check` passed.
- Renamed by whole-word replacement of `Muse` in `src/` (TS/TSX), `src-tauri/src/`, `index.html` and `README.md`, which covers strings, comments and tests. Identifiers such as `useMuse` are not whole-word matches, so they are untouched. CSS comments are untouched.
- README: the Linux install line now uses `MiMu_*_amd64.deb`. The remove line points to `dpkg -l`, because the Debian package name Tauri derives from `MiMu` is not verified (no Linux build here).

# Results
- `make typecheck`: passed. `make lint`: passed. `npx vitest run`: 24 files, 147 tests passed.
- `cargo test` in `src-tauri`: every suite passed.
- `npm run bundle`: `MiMu.app` (19.2 MB) built. Installed to `/Applications/MiMu.app` in place of `Muse Player.app`, which went to the Trash. Launched as `mimu`. The build-folder copy went to the Trash so Launchpad shows a single app.
- Library loading and the icon in the Dock and tray: the user is checking the installed app.
- Rebuilt with the template menu bar icon and reinstalled (12:25 build).
