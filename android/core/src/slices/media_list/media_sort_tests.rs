//! The cases of `media_sort_pipeline.test.ts` and `media_list_page.test.ts`.
use serde_json::{Value, json};

use super::media_filter_test_support::{Library, category, subject};
use super::{MEDIA_LIST_PAGE_SIZE, count_list_pages};
use crate::kernel::media_list_choices::{MediaSortChoice, SortDirection, SortKey};
use crate::slices::user_list::MediaListStatus;
use crate::test_support::ScratchDirectory;

fn sorted_ids(library: &mut Library, sort_key: SortKey, sort_direction: SortDirection) -> Vec<u32> {
    let mut record = category();
    record.sort_choice = Some(MediaSortChoice {
        sort_key,
        sort_direction,
    });
    library.category_ids(&record, &[])
}

#[test]
fn every_sort_orders_as_the_web_does() {
    let scratch = ScratchDirectory::new("sorts");
    // Weighted score, user score, popularity, trending, favourites, start year and update time.
    let ranked = |media_id, [weighted, user, popularity, trending, favourites, started, updated]: [u8; 7]| {
        let start_date = json!({ "year": 2000 + u16::from(started), "month": null, "day": null });
        subject(
            media_id,
            json!({ "weighted_score": weighted, "popularity": popularity, "trending": trending,
                "favourites": favourites, "start_date": start_date, "updated_at": updated }),
        )
        .on_list(MediaListStatus::Completed, user)
    };
    let mut library = Library::new(
        &scratch,
        vec![
            ranked(1, [20, 30, 20, 10, 10, 20, 10]),
            subject(4, json!({})),
            ranked(2, [10, 10, 30, 20, 30, 30, 20]),
            ranked(3, [30, 20, 10, 30, 20, 10, 30]),
        ],
    );
    library.insert_score(1, 10.0, 30.0);
    library.insert_score(2, 30.0, 20.0);
    library.insert_score(3, 20.0, 10.0);
    let cases = [
        (SortKey::AdjustedScore, [1, 2, 3, 4], [3, 2, 1, 4]),
        (SortKey::Score, [2, 3, 1, 4], [1, 3, 2, 4]),
        (SortKey::WeightedScore, [3, 1, 2, 4], [2, 1, 3, 4]),
        (SortKey::UserScore, [1, 3, 2, 4], [2, 3, 1, 4]),
        (SortKey::Popularity, [2, 1, 3, 4], [4, 3, 1, 2]),
        (SortKey::Trending, [3, 2, 1, 4], [4, 1, 2, 3]),
        (SortKey::Favourites, [2, 3, 1, 4], [4, 1, 3, 2]),
        (SortKey::Date, [2, 1, 3, 4], [3, 1, 2, 4]),
        (SortKey::DateUpdated, [3, 2, 1, 4], [1, 2, 3, 4]),
        (SortKey::DateAdded, [4, 3, 2, 1], [1, 2, 3, 4]),
    ];
    for (sort_key, descending_ids, ascending_ids) in cases {
        let descending = sorted_ids(&mut library, sort_key, SortDirection::Descending);
        assert_eq!(descending, descending_ids, "{sort_key:?}");
        let ascending = sorted_ids(&mut library, sort_key, SortDirection::Ascending);
        assert_eq!(ascending, ascending_ids, "{sort_key:?}");
    }
}

#[test]
fn a_partly_known_start_date_is_filled_in() {
    let scratch = ScratchDirectory::new("start-time");
    let started = |media_id, month: Value, day: Value, season: Value| {
        let start_date = json!({ "year": 2000, "month": month, "day": day });
        subject(media_id, json!({ "start_date": start_date, "season": season }))
    };
    let season_only = subject(2, json!({ "season": "FALL", "season_year": 2000 }));
    let mut library = Library::new(
        &scratch,
        vec![
            started(1, Value::Null, Value::Null, Value::Null),
            season_only,
            started(3, json!(5), Value::Null, json!("FALL")),
            started(4, json!(2), json!(30), Value::Null),
            started(5, json!(3), json!(1), Value::Null),
            subject(6, json!({})),
        ],
    );
    let ids = sorted_ids(&mut library, SortKey::Date, SortDirection::Descending);
    assert_eq!(ids, [2, 3, 4, 5, 1, 6]);
}

#[test]
fn a_category_is_shown_in_pages() {
    let scratch = ScratchDirectory::new("pages");
    let listed_count = MEDIA_LIST_PAGE_SIZE + 5;
    let subjects = (1..=listed_count).map(|media_id| subject(media_id, json!({})));
    let mut library = Library::new(&scratch, subjects.collect());
    let pages = [
        (0, (1..=MEDIA_LIST_PAGE_SIZE).collect::<Vec<_>>()),
        (1, (MEDIA_LIST_PAGE_SIZE + 1..=listed_count).collect()),
        (2, Vec::new()),
    ];
    for (page_index, expected_ids) in pages {
        let page = library.category_page(&category(), &[], page_index);
        assert_eq!(page, (expected_ids, listed_count), "page {page_index}");
    }
    let page_counts = [(0, 0), (1, 1), (MEDIA_LIST_PAGE_SIZE, 1), (MEDIA_LIST_PAGE_SIZE + 1, 2)];
    for (listed, expected_pages) in page_counts {
        assert_eq!(count_list_pages(listed), expected_pages, "{listed}");
    }
}
