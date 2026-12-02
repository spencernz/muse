# Steps
- [x] `src-tauri/src/artist_info.rs`:
  - Wikipedia search with a best-match parser: a musical act whose title matches, rejecting pages about works (whole words, so "singer-songwriter" is not "song"); the 1200px thumbnail before the original.
  - Deezer exact-name photo fallback.
  - Image host allowlist (`upload.wikimedia.org`, `*.dzcdn.net`) and type allowlist (JPEG, PNG, WebP), at most 8 MB.
  - Cache in `artist_info` with a 7-day retry for misses, and photos saved under `artwork/artists/`.
  - Setting `artist_info_enabled`, on by default.
  - Commands `artist_info`, `artist_info_enabled`, `set_artist_info_enabled` and `open_artist_source` (opens only the saved `https://en.wikipedia.org/` URL).
- [x] `schema.sql`: an additive `artist_info` table (`CREATE TABLE IF NOT EXISTS`, no version bump).
- [x] `src/native.ts`: the `ArtistInfo` type and four API calls.
- [x] `src/ui/artist-hero.tsx` and `src/artist-hero.css`:
  - Blurred photo backdrop, rounded portrait (initials without a photo), name, description, 4-line bio with More/Less, credits, and Pin artist.
  - Replaces the plain heading on artist pages in `library.tsx`.
- [x] `src/ui/settings.tsx`: an "Artist photos and bios" group in Library with the toggle.
- [x] Tests:
  - Rust: parsing, rejection, allowlists, cache, Deezer fallback, miss retry, and the disabled state.
  - Frontend: hero states and the setting. The API mocks in the app, settings and SSH tests are updated.
- [x] README describes the online lookup and how to turn it off.
- [x] Build and install. Review with the user's library: pending.

# Validation
- `make typecheck`, `make lint`, `npx vitest run`, `cargo test`.
- One live request each to Wikipedia and Deezer for "Taylor Swift" confirmed the reply shapes. The real reply also showed album, wedding and discography pages next to the artist, which led to the work-page rejection.

# Progress and decisions
- Review feedback (2026-12-02): the top bar (back, breadcrumb, search, Import) should blend into the hero. The hero now extends up under the bar by a measured offset (`--artist-nav-offset`, from a `ResizeObserver` on the bar, which wraps to two rows in small windows), and the bar sits above it (`z-index: 2`). Over a photo, the bar's controls switch to light text on translucent dark fills through `.content:has(.artist-hero--photo)`.
- Lookups run in Rust on the existing HTTPS-only, no-redirect client (`ai::client`), so the webview CSP stays closed to the network.
- Network errors are not cached, so a lookup made offline is retried on the next visit.

# Results
- `make typecheck`: passed. `make lint`: passed.
- `npx vitest run`: 21 files, 146 tests passed.
- `cargo test`: all suites passed (the library suite has 62, including 5 new artist-info tests).
- `cargo clippy`: not run; clippy is not installed for the toolchain (`nightly-2023-12-20`).
- `npm run bundle`: passed. Installed to `/Applications/MiMu.app` from `main` at `2f17714` and relaunched.
