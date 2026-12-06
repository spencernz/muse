# Plan

## Steps

- [x] `src/now-playing.css`: make the sticky `.now-playback` background nearly opaque from its top and add a 72px fade above it outside the visualizer.

## Validation

- `make typecheck`, `make lint`, `npx vitest run`.
- Inspect a small window with lyrics in the rebuilt app.

## Progress and decisions

- CSS-only change; no test asserts computed gradients.

## Results

- `make typecheck`: passed. `make lint`: passed. `npx vitest run`: 21 files, 150 tests passed.
- `npm run bundle -- --bundles app` built MiMu.app; installed to `/Applications/MiMu.app` (recursive diff matched) and relaunched.
- Not inspected by me in a small window; the user's screenshot defines the case to check.
