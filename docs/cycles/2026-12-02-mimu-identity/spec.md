# Status
Implementing.

# Problem and outcome
The user is renaming the app from Muse to **MiMu** ("My Music") and wants a new icon that matches the rounded theme (`docs/cycles/2026-12-02-rounded-theme/`). Everywhere people see the app's name should say MiMu, and the app should use icon concept A, "Pebble m", from the mockup (https://claude.ai/artifact/5cRN71h5AWqBd4hbrGsaTV).

# Scope
Included:
- App icon: a rounded-stroke white m with a glossy round lavender dot, on a dark macOS-style tile. The source is `design/mimu-icon.svg`, and every size in `src-tauri/icons/` is generated from it with `tauri icon`. On macOS the menu bar uses a single-colour template of the same m and dot (`src-tauri/icons/tray-template.png`, source `design/mimu-tray-template.svg`, set with `icon_as_template`), so the system tints it for light and dark menu bars. Windows and Linux trays keep the colour app icon. Decided 2026-12-02, after the user found the colour tile out of place in the menu bar.
- Name: `productName` becomes `MiMu`, the binary becomes `mimu`, and the window title and bundle description change to match.
- User-visible text in the app and the native shell: settings copy, errors, notifications, tray menu, mini player label and brand mark (`mimu.`), media-control display name, the Plex product name, the AI user agent, and the HTML title.
- README name and install paths.

Excluded:
- The bundle identifier stays `local.muse.player`. The app data folder, library, settings and keyring entries follow it, so changing it would start the app empty.
- Code identifiers (`useMuse`, CSS `--muse-*` tokens, `muse.*` storage keys, menu ids, Cargo crate name) stay as they are. They are not visible to people.
- Past cycle documents stay as history.

# Acceptance criteria
- The built macOS app is `MiMu.app` and shows the new icon in Finder and the Dock. Its window, tray tooltip, tray menu ("Show MiMu", "Quit MiMu"), notifications and system media controls say MiMu.
- `grep -rw Muse src src-tauri/src index.html` finds no user-facing strings.
- Existing library and settings still load after install, because the identifier is unchanged.
- `make typecheck`, `make lint`, `npm test` and `cargo test` (for the changed Rust strings) pass.

# Decisions and open questions
- 2026-12-02: the user chose the name MiMu and icon concept A. The colour is my call: Lavender, which continues the current brand dot. The user did not name a colour.
- The Linux package name follows `productName` (`mimu`). The rename from `muse-player` avoided a clash with Ubuntu's MusE (`ace6e6a`). `mimu` does not collide with that package.
