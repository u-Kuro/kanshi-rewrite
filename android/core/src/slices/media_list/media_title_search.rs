//! Title search, folded as the web's `search_folding.ts` does it: letter case, accents and full or half width forms
//! count as equal, spaces and punctuation do not count.
use rusqlite::Connection;
use rusqlite::functions::FunctionFlags;
use rusqlite::types::Value;
use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

use super::media_filter_clause::SqlFragment;

const FOLD_SEARCH_FUNCTION: &str = "fold_search_text";
const TITLE_COLUMNS: [&str; 3] = ["title_romaji", "title_english", "title_native"];

/// Keeps the letters and digits of every script.
pub(super) fn fold_search_text(text: &str) -> String {
    text.nfkd()
        .filter(|character| character.is_alphanumeric() && !is_combining_mark(*character))
        .collect::<String>()
        .to_lowercase()
}

/// Every connection that reads a title search needs this once.
///
/// # Errors
/// The connection refuses the function.
pub fn register_title_search(connection: &Connection) -> rusqlite::Result<()> {
    let flags = FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC | FunctionFlags::SQLITE_DIRECTONLY;
    connection.create_scalar_function(FOLD_SEARCH_FUNCTION, 1, flags, |context| {
        Ok(context.get::<Option<String>>(0)?.as_deref().map(fold_search_text))
    })
}

/// Passes a media `e` whose romaji, English or native title contains the searched text. An empty text tests nothing.
pub(super) fn title_test(searched_text: &str) -> Option<SqlFragment> {
    if searched_text.is_empty() {
        return None;
    }
    let needle = Value::Text(fold_search_text(searched_text));
    let tests = TITLE_COLUMNS.map(|column| format!("instr({FOLD_SEARCH_FUNCTION}(e.{column}), ?) > 0"));
    Some(SqlFragment {
        text: tests.join(" OR "),
        parameters: TITLE_COLUMNS.map(|_| needle.clone()).to_vec(),
    })
}
