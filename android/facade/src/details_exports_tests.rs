use kanshi_core::slices::catalog::{MEDIA_ENTRY_DETAILS_TABLE, MEDIA_ENTRY_TABLE, MEDIA_STUDIO_TABLE};

use crate::affinity_exports::{AffinityStanding, AffinityTaste};
use crate::core_facade::KanshiCore;
use crate::details_exports::MediaFormatKind;
use crate::test_support::ScratchDirectory;

const CATEGORY_ID: &str = "planning";
const TRAILER_MEDIA_ID: u32 = 7;
const SEARCHED_MEDIA_ID: u32 = 8;

fn open_core(scratch: &ScratchDirectory) -> std::sync::Arc<KanshiCore> {
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    core.add_category(CATEGORY_ID.to_owned(), CATEGORY_ID.to_owned())
        .unwrap();
    core.locked_connection()
        .execute_batch(&format!(
            "INSERT INTO {MEDIA_ENTRY_TABLE}
                (media_id, updated_at, media_type, format, title_english, title_romaji, popularity, favourites,
                trending, start_year, cover_image)
                VALUES ({TRAILER_MEDIA_ID}, 0, 'ANIME', 'TV', 'A', 'a', 5, 0, 0, 2001, 'https://example.com/c'),
                    ({SEARCHED_MEDIA_ID}, 0, 'MANGA', 'ONE_SHOT', 'Sun & Moon', 'Taiyo', 1, 0, 0, NULL,
                    'https://example.com/c');
            INSERT INTO {MEDIA_ENTRY_DETAILS_TABLE} (media_id, trailer_id, trailer_site, trailer_thumbnail)
                VALUES ({TRAILER_MEDIA_ID}, 'abc', 'youtube', 'https://example.com/t');
            INSERT INTO {MEDIA_STUDIO_TABLE} (media_id, position, name, is_main, is_animation_studio)
                VALUES ({TRAILER_MEDIA_ID}, 0, 'Studio', 1, 1), ({TRAILER_MEDIA_ID}, 1, 'Studio', 0, 1);
            INSERT INTO affinity_ranking (group_name, entries) VALUES ('genres', json_array(
                json_object('item_key', 'Drama', 'affinity_value', 4.0, 'kind', 'favorite', 'contributes', json('true')),
                json_object('item_key', 'Horror', 'affinity_value', -2.0, 'kind', 'disliked', 'contributes', json('true'))));
            INSERT INTO title_items (media_id, item_groups) VALUES ({TRAILER_MEDIA_ID}, json_array(
                json_object('group_name', 'genres', 'item_names', json_array('Horror'))));"
        ))
        .unwrap();
    core
}

#[test]
fn details_give_the_facts_and_the_links_of_one_entry() {
    let scratch = ScratchDirectory::new("media-details");
    let core = open_core(&scratch);
    let details_of = |media_id| core.read_media_details(CATEGORY_ID.to_owned(), media_id).unwrap();

    let trailer = details_of(TRAILER_MEDIA_ID).unwrap();
    assert_eq!(trailer.format, Some(MediaFormatKind::Tv));
    assert_eq!(trailer.shown_year, Some(2001));
    assert_eq!(trailer.studio_names, ["Studio"]);
    assert_eq!(trailer.banner_url.as_deref(), Some("https://example.com/t"));
    assert_eq!(trailer.anilist_page_url.as_deref(), Some("https://anilist.co/anime/7"));
    assert_eq!(
        trailer.youtube_url.as_deref(),
        Some("https://www.youtube.com/watch?v=abc")
    );

    let searched = details_of(SEARCHED_MEDIA_ID).unwrap();
    assert_eq!(
        searched.youtube_url.as_deref(),
        Some("https://www.youtube.com/results?search_query=(Sun%20%26%20Moon%20%7C%20Taiyo)%20One%20Shot")
    );
    assert!(details_of(SEARCHED_MEDIA_ID + 1).is_none());
}

#[test]
fn affinities_give_bars_for_the_whole_ranking_and_for_one_title() {
    let scratch = ScratchDirectory::new("affinity-bars");
    let core = open_core(&scratch);
    let groups = core.read_affinity_groups().unwrap();
    let shares_and_tastes: Vec<(f64, AffinityTaste)> = groups[0]
        .bars
        .iter()
        .filter_map(|bar| match bar.standing {
            AffinityStanding::Fed { bar_share, taste, .. } => Some((bar_share, taste)),
            AffinityStanding::Unfed { .. } => None,
        })
        .collect();
    let shares: Vec<f64> = shares_and_tastes.iter().map(|(bar_share, _)| *bar_share).collect();
    assert_eq!(shares, [1.0, 0.5]);
    assert_eq!(shares_and_tastes[1].1, AffinityTaste::Dislikes);

    let title = core.read_title_affinity_groups(TRAILER_MEDIA_ID).unwrap();
    assert_eq!(title[0].bars.len(), 1);
    assert_eq!(title[0].bars[0].item_name, "Horror");
    assert!(core.read_title_affinity_groups(SEARCHED_MEDIA_ID).unwrap().is_empty());
}
