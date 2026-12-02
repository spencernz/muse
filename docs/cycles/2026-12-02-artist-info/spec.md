# Status
Implementing.

# Problem and outcome
The artist page is a plain heading ("YOUR COLLECTION · Taylor Swift · Your music, on your terms.") above the albums and songs. The user wants it immersive, with a photo of the artist and a bio (2026-12-02).

Opening an artist shows a full-width hero: the artist's photo, their name, a one-line description, and a short bio with a credit link to its source. The albums and songs follow below as before.

# Scope
Included:
- **Sources** (approved by the user; MiMu was offline-only until now):
  - Wikipedia (`en.wikipedia.org/w/api.php`): search the artist name, pick the best article whose description reads as a musical act (singer, band, rapper, and so on) and whose title matches the name, then take its intro extract, short description, article URL and lead image.
  - Deezer (`api.deezer.com/search/artist`): a backup photo when Wikipedia has none, for an exact name match only.
- **Fetching and storage:**
  - Fetched once per artist on first visit, in Rust, over the existing HTTPS-only, no-redirect client.
  - Images are downloaded only from `upload.wikimedia.org` and `*.dzcdn.net`, only JPEG, PNG or WebP, at most 8 MB. They are saved under the artwork folder (`artwork/artists/`), and results go in a new `artist_info` table, so they keep working offline.
  - When nothing is found, the miss is remembered and retried after 7 days. Network errors are not cached.
- **Setting:** "Fetch artist photos and bios", in Settings → Library, on by default. When off, MiMu makes no lookups and shows only what it already saved.
- **Credit:** "From Wikipedia" (or "Photo: Deezer") is shown under the bio. Clicking it opens the saved article URL for that artist, through a Rust command, never a URL the page supplies.
- **Hero:**
  - A blurred, darkened copy of the photo fills the background, with the sharp photo in a large rounded frame.
  - The name is set large, with the description line under it.
  - The bio is clamped to 4 lines with a More/Less toggle.
  - Pin artist stays.
  - While loading, or with no info, the hero shows the name with a soft placeholder, never a broken image.

Excluded: other languages' Wikipedia, artist links beyond the credit, and editing artist info.

# Acceptance criteria
- On a well-known artist's page, the hero shows a photo, name, description, a 4-line bio with More, and a "From Wikipedia" credit that opens the article.
- With no Wikipedia image but a Deezer match, the Deezer photo shows with its credit.
- With no match, offline, or with the setting off and nothing saved, the page shows the name hero without a photo, and albums and songs still work.
- Revisiting an artist uses the saved info with no network request.
- The setting toggles and persists. When it is off, no lookups are made.
- Rust tests cover Wikipedia and Deezer parsing (best-match choice, non-musician rejection), host and type checks, and the cache with the 7-day retry. Frontend tests cover the hero states and the setting.
- `make typecheck`, `make lint`, `npm test` and `cargo test` pass.

# Decisions and open questions
- 2026-12-02: the user approved online lookups ("yea lets do that"). On by default is my call, since the user did not choose.
- Wikipedia text is CC BY-SA. The visible credit and article link satisfy attribution for an excerpt.
