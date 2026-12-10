# Steps
- [x] `src/ui/app.tsx`: add `<small className="brand-tagline">My music, my way.</small>` in `.brand`.
- [x] `src/unified-layout.css`: style `.brand-tagline`; hide it in the `max-width: 1000px` sidebar.
- [x] `src/ui/app.test.tsx`: the tagline shows in the sidebar.

# Validation
- `make typecheck`, `make lint`, `npx vitest run`.
- Browser preview at a wide and a narrow width, Light and Dark.

# Progress and decisions

# Results
- `make typecheck` passed, `make lint` passed, `npx vitest run` 23 files and 180 tests passed.
- Browser preview: tagline shows under the wordmark at 1200px in Dark and Light; at 800px the sidebar collapses and the tagline is `display: none`.
- Not checked in the native window by me; the running dev app hot-reloads it.
