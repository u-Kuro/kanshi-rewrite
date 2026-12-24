use kanshi_core::slices::catalog::MEDIA_ENTRY_TABLE;

use crate::category_exports::{CategoryHiddenMode, CategoryRefusal};
use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;
use crate::media_list_exports::{LocalMoment, MediaKind};
use crate::test_support::ScratchDirectory;

const CATEGORY: &str = "watching";
const ENGLISH_MEDIA_ID: u32 = 1;
const ROMAJI_MEDIA_ID: u32 = 2;
const COVER_ADDRESS: &str = "https://example.com/cover.jpg";
const SPRING_MOMENT: LocalMoment = LocalMoment {
    year: 2026,
    month: 4,
    epoch_seconds: 1_775_000_000,
};

fn insert_media(core: &KanshiCore, media_id: u32, media_type: &str, english: Option<&str>, romaji: &str) {
    core.locked_connection()
        .execute(
            &format!(
                "INSERT INTO {MEDIA_ENTRY_TABLE}
                    (media_id, updated_at, media_type, title_english, title_romaji, popularity, favourites, trending,
                    cover_image)
                    VALUES (?1, 0, ?2, ?3, ?4, 0, 0, 0, ?5)"
            ),
            (media_id, media_type, english, romaji, COVER_ADDRESS),
        )
        .unwrap();
}

fn shown_ids(core: &KanshiCore, searched_text: &str) -> Vec<u32> {
    let page = core
        .read_category_page(CATEGORY.to_owned(), searched_text.to_owned(), 0, SPRING_MOMENT)
        .unwrap();
    let mut media_ids: Vec<u32> = page.cards.iter().map(|card| card.media_id).collect();
    media_ids.sort_unstable();
    media_ids
}

fn open_core_with_two_media(scratch: &ScratchDirectory) -> std::sync::Arc<KanshiCore> {
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    core.add_category(CATEGORY.to_owned(), CATEGORY.to_owned()).unwrap();
    insert_media(&core, ENGLISH_MEDIA_ID, "ANIME", Some("Alpha"), "Arufa");
    insert_media(&core, ROMAJI_MEDIA_ID, "MANGA", None, "Beta");
    core
}

#[test]
fn a_page_gives_the_cards_the_category_shows() {
    let scratch = ScratchDirectory::new("media-page");
    let core = open_core_with_two_media(&scratch);
    let category_id = || CATEGORY.to_owned();
    core.hide_media_in_category(category_id(), ENGLISH_MEDIA_ID).unwrap();
    assert_eq!(shown_ids(&core, ""), [ROMAJI_MEDIA_ID]);
    core.set_category_hidden_media_mode(category_id(), CategoryHiddenMode::ShowAll)
        .unwrap();
    assert_eq!(shown_ids(&core, ""), [ENGLISH_MEDIA_ID, ROMAJI_MEDIA_ID]);
    assert_eq!(shown_ids(&core, "beta"), [ROMAJI_MEDIA_ID]);

    let page = core
        .read_category_page(category_id(), "alpha".to_owned(), 0, SPRING_MOMENT)
        .unwrap();
    assert_eq!((page.listed_count, page.page_count), (1, 1));
    let card = &page.cards[0];
    assert_eq!(card.shown_title.as_deref(), Some("Alpha"));
    assert_eq!(card.media_kind, Some(MediaKind::Anime));
    assert_eq!(card.cover_image_url, COVER_ADDRESS);
    assert_eq!(card.weighted_score, None);
    assert!(card.is_hidden_in_category);
}

#[test]
fn an_unknown_category_or_an_impossible_month_is_refused() {
    let scratch = ScratchDirectory::new("media-page-refused");
    let core = open_core_with_two_media(&scratch);
    assert!(matches!(
        core.read_category_page("missing".to_owned(), String::new(), 0, SPRING_MOMENT),
        Err(FacadeError::CategoryRefused {
            refusal: CategoryRefusal::UnknownCategory
        })
    ));
    let impossible = LocalMoment {
        month: 13,
        ..SPRING_MOMENT
    };
    assert!(matches!(
        core.read_category_page(CATEGORY.to_owned(), String::new(), 0, impossible),
        Err(FacadeError::InvalidArgument { .. })
    ));
}
