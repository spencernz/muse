//! Artist photos and bios fetched online (Wikipedia, with Deezer as a photo fallback) and kept locally.
//! One lookup per artist; results and misses are cached so later visits work offline.
use crate::db::{now, Db, Result};
use rusqlite::{params, OptionalExtension};
use serde::Serialize;
use serde_json::Value;
use std::sync::Arc;

pub const SETTING: &str = "artist_info_enabled";
/// A miss is retried after a week; found artists are kept.
const RETRY_MISSING: i64 = 7 * 24 * 60 * 60;
const IMAGE_LIMIT: u64 = 8 * 1024 * 1024;
const MUSIC_WORDS: &[&str] = &[
    "singer", "songwriter", "musician", "rapper", "band", "group", "duo", "trio", "composer",
    "producer", "dj", "disc jockey", "vocalist", "guitarist", "pianist", "drummer", "orchestra",
    "ensemble", "recording artist", "music", "boy band", "girl group", "rock", "hip hop", "pop",
];

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistInfo {
    pub name: String,
    pub description: Option<String>,
    pub bio: Option<String>,
    pub image: Option<String>,
    /// "wikipedia" or "deezer": who supplied the photo, for the credit line.
    pub image_source: Option<String>,
    pub has_source: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub struct WikiPage {
    pub title: String,
    pub description: Option<String>,
    pub extract: Option<String>,
    pub url: String,
    pub image: Option<String>,
}

/// Network side, swappable in tests.
pub trait ArtistSource: Send + Sync {
    fn wikipedia(&self, name: &str) -> Result<Option<WikiPage>>;
    fn deezer_image(&self, name: &str) -> Result<Option<String>>;
    /// Downloads an allowed image and returns its bytes and file extension.
    fn image(&self, url: &str) -> Result<(Vec<u8>, &'static str)>;
}

fn normalize(value: &str) -> String {
    value
        .split('(')
        .next()
        .unwrap_or(value)
        .chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}
/// Pages about a work or event rather than the act itself.
const WORK_WORDS: &[&str] = &[
    "album", "song", "single", "discography", "tour", "film", "soundtrack", "video", "concert",
    "wedding", "documentary", "extended play", "list of",
];
fn musical(description: &str) -> bool {
    let description = description.to_lowercase();
    MUSIC_WORDS.iter().any(|word| description.contains(word))
}
/// Whole-word match (plurals included), so "singer-songwriter" does not count as "song".
fn about_a_work(text: &str) -> bool {
    let text = text.to_lowercase();
    let words: Vec<&str> = text.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).collect();
    WORK_WORDS.iter().any(|work| {
        if work.contains(' ') {
            text.contains(work)
        } else {
            words.iter().any(|w| w == work || w.strip_suffix('s') == Some(work))
        }
    })
}

/// Picks the best Wikipedia search result: a musical act whose title matches the name (an exact
/// match beats a containing one; earlier search results win ties). Non-musical pages are rejected.
pub fn parse_wikipedia(name: &str, value: &Value) -> Option<WikiPage> {
    let wanted = normalize(name);
    if wanted.is_empty() {
        return None;
    }
    let mut pages: Vec<&Value> = value["query"]["pages"].as_array()?.iter().collect();
    pages.sort_by_key(|page| page["index"].as_i64().unwrap_or(i64::MAX));
    let mut best: Option<(u8, &Value)> = None;
    for page in pages {
        let title = page["title"].as_str().unwrap_or_default();
        let description = page["description"].as_str().unwrap_or_default();
        let paren = title
            .split_once('(')
            .map(|(_, rest)| rest.to_lowercase())
            .unwrap_or_default();
        if (!musical(description) && !musical(&paren)) || about_a_work(description) || about_a_work(&paren) {
            continue;
        }
        let candidate = normalize(title);
        let rank = if candidate == wanted {
            2
        } else if candidate.contains(&wanted) || wanted.contains(&candidate) {
            1
        } else {
            continue;
        };
        if best.is_none_or(|(current, _)| rank > current) {
            best = Some((rank, page));
        }
    }
    let page = best?.1;
    let text = |key: &str| {
        page[key]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
    };
    Some(WikiPage {
        title: page["title"].as_str()?.to_string(),
        description: text("description"),
        extract: text("extract"),
        url: page["fullurl"].as_str()?.to_string(),
        // The 1200px thumbnail first: originals can be many megabytes.
        image: page["thumbnail"]["source"]
            .as_str()
            .or(page["original"]["source"].as_str())
            .map(String::from),
    })
}

/// Deezer: only an exact (case- and punctuation-insensitive) name match supplies a photo.
pub fn parse_deezer(name: &str, value: &Value) -> Option<String> {
    let wanted = normalize(name);
    value["data"].as_array()?.iter().find_map(|artist| {
        (normalize(artist["name"].as_str()?) == wanted)
            .then(|| artist["picture_xl"].as_str().map(String::from))
            .flatten()
    })
}

/// Only HTTPS images from Wikimedia's upload host or Deezer's CDN.
pub fn allowed_image(url: &str) -> bool {
    let Ok(url) = url::Url::parse(url) else {
        return false;
    };
    url.scheme() == "https"
        && url.host_str().is_some_and(|host| {
            host == "upload.wikimedia.org" || host == "dzcdn.net" || host.ends_with(".dzcdn.net")
        })
}
pub fn image_extension(content_type: &str) -> Option<&'static str> {
    match content_type.split(';').next()?.trim() {
        "image/jpeg" => Some("jpg"),
        "image/png" => Some("png"),
        "image/webp" => Some("webp"),
        _ => None,
    }
}

#[derive(Default)]
pub struct HttpArtistSource;
impl HttpArtistSource {
    fn json(&self, url: url::Url) -> Result<Value> {
        let response = crate::ai::client()?
            .get(url)
            .send()
            .map_err(|_| "Artist info is unavailable offline.")?;
        if !response.status().is_success() {
            return Err("The artist info service did not respond.".into());
        }
        serde_json::from_slice(&crate::ai::bytes(response, 2 * 1024 * 1024)?)
            .map_err(|_| "The artist info service sent an unexpected reply.".into())
    }
}
impl ArtistSource for HttpArtistSource {
    fn wikipedia(&self, name: &str) -> Result<Option<WikiPage>> {
        let url = url::Url::parse_with_params(
            "https://en.wikipedia.org/w/api.php",
            &[
                ("action", "query"),
                ("format", "json"),
                ("formatversion", "2"),
                ("generator", "search"),
                ("gsrsearch", name),
                ("gsrlimit", "8"),
                ("gsrnamespace", "0"),
                ("prop", "extracts|pageimages|description|info"),
                ("exintro", "1"),
                ("explaintext", "1"),
                ("exlimit", "8"),
                ("piprop", "original|thumbnail"),
                ("pithumbsize", "1200"),
                ("inprop", "url"),
                ("redirects", "1"),
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(parse_wikipedia(name, &self.json(url)?))
    }
    fn deezer_image(&self, name: &str) -> Result<Option<String>> {
        let url = url::Url::parse_with_params(
            "https://api.deezer.com/search/artist",
            &[("q", name), ("limit", "5")],
        )
        .map_err(|e| e.to_string())?;
        Ok(parse_deezer(name, &self.json(url)?))
    }
    fn image(&self, url: &str) -> Result<(Vec<u8>, &'static str)> {
        if !allowed_image(url) {
            return Err("Artist photo host is not allowed.".into());
        }
        let response = crate::ai::client()?
            .get(url)
            .send()
            .map_err(|_| "Artist photo is unavailable offline.")?;
        if !response.status().is_success() {
            return Err("The artist photo could not be downloaded.".into());
        }
        let extension = response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .and_then(image_extension)
            .ok_or("The artist photo is not a supported image.")?;
        Ok((crate::ai::bytes(response, IMAGE_LIMIT)?, extension))
    }
}

#[derive(Clone)]
pub struct ArtistInfoService {
    db: Db,
    source: Arc<dyn ArtistSource>,
}
impl ArtistInfoService {
    pub fn new(db: Db, source: Arc<dyn ArtistSource>) -> Self {
        Self { db, source }
    }
    pub fn enabled(&self) -> bool {
        self.db.setting::<bool>(SETTING).unwrap_or(true)
    }
    pub fn set_enabled(&self, enabled: bool) -> Result<()> {
        self.db.set_setting(SETTING, &enabled)
    }
    fn cached(&self, name: &str) -> Result<Option<(ArtistInfo, bool, i64)>> {
        self.db
            .connect()?
            .query_row(
                "SELECT description,bio,image,image_source,source_url,found,fetched_at FROM artist_info WHERE name=?",
                [name],
                |r| {
                    let found: i64 = r.get(5)?;
                    let source_url: Option<String> = r.get(4)?;
                    Ok((
                        ArtistInfo {
                            name: name.to_string(),
                            description: r.get(0)?,
                            bio: r.get(1)?,
                            image: r.get(2)?,
                            image_source: r.get(3)?,
                            has_source: source_url.is_some(),
                        },
                        found != 0,
                        r.get(6)?,
                    ))
                },
            )
            .optional()
            .map_err(|e| e.to_string())
    }
    pub fn source_url(&self, name: &str) -> Result<Option<String>> {
        self.db
            .connect()?
            .query_row("SELECT source_url FROM artist_info WHERE name=?", [name], |r| r.get(0))
            .optional()
            .map(Option::flatten)
            .map_err(|e| e.to_string())
    }
    /// Saved info first; an online lookup only when enabled and not found (or a miss older than a week).
    pub fn get(&self, name: &str) -> Result<Option<ArtistInfo>> {
        let name = name.trim();
        if name.is_empty() {
            return Ok(None);
        }
        let cached = self.cached(name)?;
        match &cached {
            Some((info, true, _)) => return Ok(Some(info.clone())),
            Some((_, false, at)) if now() - at < RETRY_MISSING => return Ok(None),
            _ if !self.enabled() => return Ok(None),
            _ => {}
        }
        let page = self.source.wikipedia(name)?;
        let mut image_url = page.as_ref().and_then(|p| p.image.clone()).filter(|u| allowed_image(u));
        let mut image_source = image_url.as_ref().map(|_| "wikipedia");
        if image_url.is_none() {
            image_url = self.source.deezer_image(name).ok().flatten().filter(|u| allowed_image(u));
            image_source = image_url.as_ref().map(|_| "deezer");
        }
        let image = match image_url {
            Some(url) => match self.source.image(&url) {
                Ok((bytes, extension)) => Some(self.save_image(name, &bytes, extension)?),
                Err(_) => {
                    image_source = None;
                    None
                }
            },
            None => None,
        };
        let found = page.is_some() || image.is_some();
        let (description, bio, source_url) = page
            .map(|p| (p.description, p.extract, Some(p.url)))
            .unwrap_or_default();
        self.db.connect()?.execute(
            "INSERT INTO artist_info(name,description,bio,image,image_source,source_url,found,fetched_at) VALUES (?,?,?,?,?,?,?,?)
             ON CONFLICT(name) DO UPDATE SET description=excluded.description,bio=excluded.bio,image=excluded.image,image_source=excluded.image_source,source_url=excluded.source_url,found=excluded.found,fetched_at=excluded.fetched_at",
            params![name, description, bio, image, image_source, source_url, found as i64, now()],
        ).map_err(|e| e.to_string())?;
        Ok(found.then(|| ArtistInfo {
            name: name.to_string(),
            description,
            bio,
            image,
            image_source: image_source.map(String::from),
            has_source: source_url.is_some(),
        }))
    }
    fn save_image(&self, name: &str, bytes: &[u8], extension: &str) -> Result<String> {
        let dir = self.db.artwork.join("artists");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let key = blake3::hash(name.to_lowercase().as_bytes()).to_hex();
        let path = dir.join(format!("{}.{extension}", &key[..32]));
        std::fs::write(&path, bytes).map_err(|_| "Could not save the artist photo.")?;
        Ok(path.to_string_lossy().into_owned())
    }
}

#[tauri::command]
pub async fn artist_info(
    name: String,
    state: tauri::State<'_, ArtistInfoService>,
) -> Result<Option<ArtistInfo>> {
    let service = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || service.get(&name))
        .await
        .map_err(|_| "Could not load artist info.")?
}
#[tauri::command]
pub fn artist_info_enabled(state: tauri::State<'_, ArtistInfoService>) -> bool {
    state.enabled()
}
#[tauri::command]
pub fn set_artist_info_enabled(enabled: bool, state: tauri::State<'_, ArtistInfoService>) -> Result<()> {
    state.set_enabled(enabled)
}
/// Opens the saved article for this artist; the page never supplies the URL itself.
#[tauri::command]
pub fn open_artist_source(name: String, state: tauri::State<'_, ArtistInfoService>) -> Result<()> {
    let url = state.source_url(&name)?.ok_or("No source saved for this artist.")?;
    if !url.starts_with("https://en.wikipedia.org/") {
        return Err("The saved source is not a Wikipedia article.".into());
    }
    open::that_detached(url).map_err(|_| "Could not open your browser.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::atomic::{AtomicUsize, Ordering};

    fn page(index: i64, title: &str, description: &str) -> Value {
        json!({"index": index, "title": title, "description": description, "extract": format!("{title} bio."),
               "fullurl": format!("https://en.wikipedia.org/wiki/{}", title.replace(' ', "_")),
               "original": {"source": "https://upload.wikimedia.org/a.jpg"}})
    }
    #[test]
    fn picks_the_matching_musical_act_and_rejects_others() {
        let reply = json!({"query": {"pages": [
            page(1, "Muse (mythology)", "Greek goddesses of the arts"),
            page(2, "Muse (band)", "English rock band"),
            page(3, "Muse Records", "American jazz record label"),
        ]}});
        let found = parse_wikipedia("Muse", &reply).unwrap();
        assert_eq!(found.title, "Muse (band)");
        assert_eq!(found.image.as_deref(), Some("https://upload.wikimedia.org/a.jpg"));
        let exact = json!({"query": {"pages": [
            page(1, "Taylor Swift (album)", "2006 studio album by the singer Taylor Swift"),
            page(2, "Taylor Swift albums discography", "Albums by American singer-songwriter"),
            page(3, "Taylor Swift", "American singer-songwriter (born 1989)"),
        ]}});
        assert_eq!(parse_wikipedia("Taylor Swift", &exact).unwrap().title, "Taylor Swift");
        let none = json!({"query": {"pages": [page(1, "Adele (given name)", "female given name")]}});
        assert!(!about_a_work("American singer-songwriter"));
        assert!(about_a_work("2006 studio albums"));
        assert!(parse_wikipedia("Adele", &none).is_none());
        assert!(parse_wikipedia("Anyone", &json!({})).is_none());
    }
    #[test]
    fn deezer_needs_an_exact_name_and_images_need_an_allowed_host_and_type() {
        let reply = json!({"data": [{"name": "Olivia Rodrigo Tribute", "picture_xl": "https://cdn-images.dzcdn.net/x.jpg"},
                                    {"name": "Olivia Rodrigo", "picture_xl": "https://cdn-images.dzcdn.net/y.jpg"}]});
        assert_eq!(parse_deezer("olivia rodrigo", &reply).as_deref(), Some("https://cdn-images.dzcdn.net/y.jpg"));
        assert!(parse_deezer("Olivia", &reply).is_none());
        assert!(allowed_image("https://upload.wikimedia.org/wikipedia/commons/a.jpg"));
        assert!(allowed_image("https://e-cdns-images.dzcdn.net/a.jpg"));
        assert!(!allowed_image("http://upload.wikimedia.org/a.jpg"));
        assert!(!allowed_image("https://evil.example/upload.wikimedia.org/a.jpg"));
        assert!(!allowed_image("https://notdzcdn.net/a.jpg"));
        assert_eq!(image_extension("image/jpeg; charset=binary"), Some("jpg"));
        assert_eq!(image_extension("image/svg+xml"), None);
    }

    struct Fake { calls: AtomicUsize, page: Option<WikiPage>, deezer: Option<String> }
    impl ArtistSource for Fake {
        fn wikipedia(&self, _: &str) -> Result<Option<WikiPage>> { self.calls.fetch_add(1, Ordering::SeqCst); Ok(self.page.clone()) }
        fn deezer_image(&self, _: &str) -> Result<Option<String>> { Ok(self.deezer.clone()) }
        fn image(&self, _: &str) -> Result<(Vec<u8>, &'static str)> { Ok((vec![1, 2, 3], "jpg")) }
    }
    fn make(page: Option<WikiPage>, deezer: Option<String>) -> (ArtistInfoService, Arc<Fake>, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::new(dir.path()).unwrap();
        let fake = Arc::new(Fake { calls: AtomicUsize::new(0), page, deezer });
        (ArtistInfoService::new(db, fake.clone()), fake, dir)
    }
    fn wiki(image: Option<&str>) -> WikiPage {
        WikiPage { title: "Adele".into(), description: Some("English singer".into()), extract: Some("Adele is a singer.".into()),
                   url: "https://en.wikipedia.org/wiki/Adele".into(), image: image.map(String::from) }
    }
    #[test]
    fn caches_found_artists_and_saves_the_photo_locally() {
        let (service, fake, _dir) = make(Some(wiki(Some("https://upload.wikimedia.org/adele.jpg"))), None);
        let info = service.get("Adele").unwrap().unwrap();
        assert_eq!(info.bio.as_deref(), Some("Adele is a singer."));
        assert_eq!(info.image_source.as_deref(), Some("wikipedia"));
        assert!(std::path::Path::new(info.image.as_deref().unwrap()).exists());
        assert!(info.has_source);
        assert_eq!(service.get("Adele").unwrap(), Some(info));
        assert_eq!(fake.calls.load(Ordering::SeqCst), 1, "a saved artist makes no second lookup");
        assert_eq!(service.source_url("Adele").unwrap().as_deref(), Some("https://en.wikipedia.org/wiki/Adele"));
    }
    #[test]
    fn falls_back_to_deezer_for_the_photo_and_remembers_misses() {
        let (service, _, _dir) = make(Some(wiki(None)), Some("https://cdn-images.dzcdn.net/adele.jpg".into()));
        assert_eq!(service.get("Adele").unwrap().unwrap().image_source.as_deref(), Some("deezer"));
        let (service, fake, _dir) = make(None, None);
        assert!(service.get("Nobody").unwrap().is_none());
        assert!(service.get("Nobody").unwrap().is_none());
        assert_eq!(fake.calls.load(Ordering::SeqCst), 1, "a recent miss is not retried");
    }
    #[test]
    fn makes_no_lookup_when_turned_off() {
        let (service, fake, _dir) = make(Some(wiki(None)), None);
        assert!(service.enabled());
        service.set_enabled(false).unwrap();
        assert!(!service.enabled());
        assert!(service.get("Adele").unwrap().is_none());
        assert_eq!(fake.calls.load(Ordering::SeqCst), 0);
    }
}
