use std::collections::BTreeSet;

use rusqlite::Connection;

use super::*;
use crate::kernel::media_list_choices::{MediaFilterRecord, MediaSortChoice, SortDirection, SortKey};
use crate::slices::catalog::MediaId;
use crate::test_support::{ScratchDirectory, open_scratch_store};

fn id(text: &str) -> CategoryId {
    CategoryId::try_from(text.to_owned()).unwrap()
}

fn name(text: &str) -> CategoryName {
    CategoryName::new(text).unwrap()
}

fn media(number: u32) -> MediaId {
    MediaId::new(number).unwrap()
}

fn media_set(numbers: &[u32]) -> BTreeSet<MediaId> {
    numbers.iter().copied().map(media).collect()
}

const CHOSEN_SORT: MediaSortChoice = MediaSortChoice {
    sort_key: SortKey::Trending,
    sort_direction: SortDirection::Ascending,
};

fn chosen_title_filters() -> MediaFilterRecord {
    let mut chosen_filters = MediaFilterRecord::default();
    chosen_filters.title.needle = "frieren".to_owned();
    chosen_filters
}

fn add_plain_category(connection: &mut Connection, category: &str, shown_name: &str) -> Result<(), CategoryStoreError> {
    let empty_fields = CategoryCopiedFields::default();
    add_category(connection, &id(category), &name(shown_name), &empty_fields)
}

/// A store holding the categories `first` and `second`.
fn with_two_categories(test_name: &str, check: impl FnOnce(&mut Connection)) {
    let scratch = ScratchDirectory::new(test_name);
    let mut connection = open_scratch_store(&scratch);
    for category in ["first", "second"] {
        add_plain_category(&mut connection, category, category).unwrap();
    }
    check(&mut connection);
}

fn listed(connection: &mut Connection) -> Vec<(CategoryId, String, u32, BTreeSet<MediaId>)> {
    read_category_list(connection)
        .unwrap()
        .into_iter()
        .map(|record| {
            let shown_name = record.name.as_str().to_owned();
            (record.category_id, shown_name, record.position, record.hidden_media_ids)
        })
        .collect()
}

fn row(category: &str, position: u32, hidden: &[u32]) -> (CategoryId, String, u32, BTreeSet<MediaId>) {
    (id(category), category.to_owned(), position, media_set(hidden))
}

#[test]
fn appends_renames_and_refuses_a_taken_id() {
    with_two_categories("append", |connection| {
        let taken = add_plain_category(connection, "first", "again");
        assert!(matches!(taken, Err(CategoryStoreError::DuplicateCategory)));
        assert_eq!(listed(connection), [row("first", 0, &[]), row("second", 1, &[])]);
        let ensured = ensure_category_list(connection, &id("third"), &name("third")).unwrap();
        assert_eq!(ensured.len(), 2);
        rename_category(connection, &id("first"), &name("  renamed ")).unwrap();
        assert_eq!(listed(connection)[0].1, "renamed");
        assert!(CategoryName::new("   ").is_none());
    });
}

#[test]
fn reorders_only_the_exact_set() {
    with_two_categories("reorder", |connection| {
        for wrong in [vec![id("second")], vec![id("second"), id("second")]] {
            let refused = reorder_categories(connection, &wrong);
            assert!(matches!(refused, Err(CategoryStoreError::ReorderMismatch)));
        }
        reorder_categories(connection, &[id("second"), id("first")]).unwrap();
        assert_eq!(listed(connection), [row("second", 0, &[]), row("first", 1, &[])]);
    });
}

#[test]
fn deletes_all_but_the_last() {
    with_two_categories("delete", |connection| {
        hide_media_in_category(connection, &id("first"), media(7)).unwrap();
        delete_category(connection, &id("first")).unwrap();
        let last = delete_category(connection, &id("second"));
        assert!(matches!(last, Err(CategoryStoreError::LastCategory)));
        let gone = delete_category(connection, &id("first"));
        assert!(matches!(gone, Err(CategoryStoreError::UnknownCategory)));
        add_plain_category(connection, "first", "first").unwrap();
        assert_eq!(listed(connection), [row("second", 1, &[]), row("first", 2, &[])]);
    });
}

#[test]
fn unhides_and_restores() {
    with_two_categories("unhide", |connection| {
        for number in [9, 3, 9] {
            hide_media_in_category(connection, &id("first"), media(number)).unwrap();
        }
        hide_media_in_category(connection, &id("second"), media(5)).unwrap();
        let everything = unhide_everything(connection).unwrap();
        assert_eq!(listed(connection), [row("first", 0, &[]), row("second", 1, &[])]);
        hide_media_in_category(connection, &id("first"), media(4)).unwrap();
        delete_category(connection, &id("second")).unwrap();
        restore_hidden_snapshot(connection, &everything).unwrap();
        assert_eq!(listed(connection), [row("first", 0, &[3, 4, 9])]);
        show_media_in_category(connection, &id("first"), media(4)).unwrap();
        let one = unhide_all_in_category(connection, &id("first")).unwrap();
        assert_eq!(one[0].hidden_media_ids, media_set(&[3, 9]));
        set_category_hidden_media_mode(connection, &id("first"), HiddenMediaMode::ShowAll).unwrap();
        let records = read_category_list(connection).unwrap();
        assert_eq!(records[0].hidden_media_mode, HiddenMediaMode::ShowAll);
    });
}

#[test]
fn keeps_filters_and_sort_for_the_chosen_category_only() {
    with_two_categories("choices", |connection| {
        let chosen_filters = chosen_title_filters();
        set_category_media_filters(connection, &id("first"), &chosen_filters).unwrap();
        set_category_sort_choice(connection, &id("first"), CHOSEN_SORT).unwrap();
        let records = read_category_list(connection).unwrap();
        assert_eq!(records[0].media_filters.as_deref(), Some(&chosen_filters));
        assert_eq!(records[0].sort_choice, Some(CHOSEN_SORT));
        assert_eq!((&records[1].media_filters, records[1].sort_choice), (&None, None));
    });
}

#[test]
fn copies_hidden_media_mode_filters_and_sort() {
    with_two_categories("copy", |connection| {
        let copied_fields = CategoryCopiedFields {
            hidden_media_ids: media_set(&[3, 9]),
            hidden_media_mode: HiddenMediaMode::ShowAll,
            media_filters: Some(Box::new(chosen_title_filters())),
            sort_choice: Some(CHOSEN_SORT),
        };
        add_category(connection, &id("third"), &name("third"), &copied_fields).unwrap();
        let expected_copy = CategoryRecord {
            category_id: id("third"),
            name: name("third"),
            position: 2,
            hidden_media_ids: copied_fields.hidden_media_ids,
            hidden_media_mode: copied_fields.hidden_media_mode,
            media_filters: copied_fields.media_filters,
            sort_choice: copied_fields.sort_choice,
        };
        assert_eq!(read_category_list(connection).unwrap().pop(), Some(expected_copy));
    });
}
