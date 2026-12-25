//! The `YouTube` addresses of a media, as `trailer_search_query.ts` and `trailer_watch_url.ts` build them for the web.
use std::fmt::Write;

use crate::kernel::anilist_enums::MediaFormat;

const YOUTUBE_WATCH_URL_PREFIX: &str = "https://www.youtube.com/watch?v=";
const YOUTUBE_SEARCH_URL_PREFIX: &str = "https://www.youtube.com/results?search_query=";
const TRAILER_SEARCH_TITLE_SEPARATOR: &str = " | ";
/// The bytes `encodeURIComponent` leaves as they are, besides ASCII letters and digits.
const UNESCAPED_MARKS: &[u8] = b"-_.!~*'()";

/// English first, as the old app joined them.
#[derive(Debug, Clone, Copy)]
pub struct TrailerSearchTitles<'a> {
    pub english: Option<&'a str>,
    pub romaji: Option<&'a str>,
    pub native: Option<&'a str>,
}

fn encode_component(text: &str) -> String {
    let mut encoded = String::with_capacity(text.len());
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || UNESCAPED_MARKS.contains(&byte) {
            encoded.push(char::from(byte));
        } else {
            // Writing into a String cannot fail.
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}

/// The titles without blanks and without repeats that differ only by letter case.
fn distinct_titles(titles: TrailerSearchTitles<'_>) -> Vec<&str> {
    let mut lowered_titles = Vec::new();
    [titles.english, titles.romaji, titles.native]
        .into_iter()
        .flatten()
        .map(str::trim)
        .filter(|title| {
            let lowered = title.to_lowercase();
            let is_new = !lowered.is_empty() && !lowered_titles.contains(&lowered);
            lowered_titles.push(lowered);
            is_new
        })
        .collect()
}

fn search_word(format: Option<MediaFormat>) -> &'static str {
    match format {
        Some(MediaFormat::Manga) => "Manga",
        Some(MediaFormat::OneShot) => "One Shot",
        Some(MediaFormat::Novel) => "Novel",
        _ => "Anime",
    }
}

/// The keyword search for a media; none when it has no title to search for.
#[must_use]
pub fn trailer_search_url(titles: TrailerSearchTitles<'_>, format: Option<MediaFormat>) -> Option<String> {
    let found = distinct_titles(titles);
    let joined = found.join(TRAILER_SEARCH_TITLE_SEPARATOR);
    let title_group = match found.len() {
        0 => return None,
        1 => joined,
        _ => format!("({joined})"),
    };
    let query = format!("{title_group} {}", search_word(format));
    Some(format!("{YOUTUBE_SEARCH_URL_PREFIX}{}", encode_component(&query)))
}

/// The page that plays one trailer.
#[must_use]
pub fn trailer_watch_url(trailer_id: &str) -> String {
    format!("{YOUTUBE_WATCH_URL_PREFIX}{}", encode_component(trailer_id))
}
