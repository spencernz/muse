# Sidebar tagline

## Status
complete

## Problem and outcome
The sidebar shows only the "mimu." wordmark. The user wants the tagline "My music, my way." under it.

## Scope
Included: the tagline under the wordmark in the full-width sidebar.
Excluded: the collapsed sidebar (window under 1000px), which keeps the small "m." mark only; the app icon and window title.

## Acceptance criteria
- With the full sidebar, "My music, my way." shows under "mimu." in smaller, muted text, in Light and Dark.
- With the collapsed sidebar, the tagline is hidden and the "m." mark is unchanged.

## Decisions and open questions
- The tagline is a `<small>` with its own class, so the `.brand span` rules for the accent dot and the collapsed mark do not apply to it.
