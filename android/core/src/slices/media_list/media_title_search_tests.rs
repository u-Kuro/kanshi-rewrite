//! The cases of `search_folding.test.ts` and `media_title_search.test.ts`.
use serde_json::json;

use super::media_filter_test_support::{Library, category, subject};
use super::media_title_search::fold_search_text;
use crate::test_support::ScratchDirectory;

#[test]
fn a_searched_text_is_folded_as_on_the_web() {
    let cases = [
        ("Steins;GATE", "steinsgate"),
        ("Re: Zero - Break Time!", "rezerobreaktime"),
        ("Pokémon Évolution", "pokemonevolution"),
        ("ＭＯＢ　１００", "mob100"),
        ("ﾓﾌﾞ", "モフ"),
        ("Мастер и Маргарита", "мастеримаргарита"),
    ];
    for (written_text, folded_text) in cases {
        assert_eq!(fold_search_text(written_text), folded_text, "{written_text}");
    }
}

#[test]
fn a_media_is_found_by_any_of_its_titles() {
    let scratch = ScratchDirectory::new("title-search");
    let titled = |media_id, romaji: Option<&str>, english: Option<&str>, native: Option<&str>| {
        subject(
            media_id,
            json!({ "title": { "romaji": romaji, "english": english, "native": native } }),
        )
    };
    let mut library = Library::new(
        &scratch,
        vec![
            titled(11, Some("Sousou no Frieren"), None, None),
            titled(12, Some("Shingeki no Kyojin"), Some("Attack on Titan"), None),
            titled(13, None, None, Some("葬送のフリーレン")),
            titled(14, None, None, None),
        ],
    );
    let cases: [(&str, &[u32]); 6] = [
        ("ATTACK ON", &[12]),
        (" no ", &[11, 12]),
        ("フリーレン", &[13]),
        ("vinland", &[]),
        ("", &[11, 12, 13, 14]),
        // Folds to nothing, which every title contains.
        ("!!!", &[11, 12, 13]),
    ];
    for (searched_text, expected_ids) in cases {
        let (media_ids, listed_count) = library.searched_page(&category(), &[], searched_text, 0);
        assert_eq!(media_ids, expected_ids, "{searched_text}");
        assert_eq!(listed_count as usize, expected_ids.len(), "{searched_text}");
        let filter = json!({ "title": { "condition_kind": "text", "needle": searched_text } });
        library.check(&[(searched_text, filter, expected_ids)]);
    }
}
