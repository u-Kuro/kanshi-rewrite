use rusqlite::Connection;
use serde_json::{Value, json};

use super::{ImportError, ImportReport, has_media_entries, import_initial_data};
use crate::database::open_store;
use crate::kernel::storage::OpenedStore;
use crate::test_support::{ScratchDirectory, contract_fixture, gzip_lines, initial_data_manifest, record_line};

fn entry(media_id: u32) -> Value {
    let mut record: Value = serde_json::from_str(contract_fixture!("media_entry_record.json")).unwrap();
    record["media_id"] = json!(media_id);
    record
}

fn details(media_id: u32) -> Value {
    json!({
        "media_id": media_id, "description": "A story", "banner_image": null, "duration": 24,
        "trailer": { "trailer_id": "abc", "site": "youtube", "thumbnail": null },
    })
}

fn catalog_file(media_id: u32) -> Vec<u8> {
    gzip_lines(&[
        initial_data_manifest(&[
            ("catalog_sync_mark", 1),
            ("media_entry", 1),
            ("media_entry_details", 1),
            ("tag_category", 1),
        ]),
        record_line("catalog_sync_mark", &json!({ "latest_updated_at": 77 })),
        record_line("media_entry", &entry(media_id)),
        record_line("media_entry_details", &details(media_id)),
        record_line("tag_category", &json!({})),
    ])
}

struct Store {
    connection: Connection,
    _scratch: ScratchDirectory,
}

impl Store {
    fn new(test_name: &str) -> Self {
        let scratch = ScratchDirectory::new(test_name);
        let OpenedStore::Ready(connection) = open_store(&scratch.database_path()).unwrap() else {
            panic!("a new store is never from a newer release");
        };
        Self {
            connection,
            _scratch: scratch,
        }
    }

    fn import(&mut self, compressed: &[u8]) -> Result<ImportReport, ImportError> {
        import_initial_data(&mut self.connection, compressed)
    }

    fn number(&self, query: &str) -> u32 {
        self.connection.query_row(query, [], |row| row.get(0)).unwrap()
    }
}

#[test]
fn stores_every_field_and_replaces_the_old_catalog() {
    let mut store = Store::new("import");
    let report = store.import(&catalog_file(1)).unwrap();
    assert_eq!(report.skipped_record_counts.get("tag_category"), Some(&1));
    store.import(&catalog_file(2)).unwrap();

    assert_eq!(store.number("SELECT media_id FROM media_entry"), 2);
    assert_eq!(store.number("SELECT media_id FROM media_entry_details"), 2);
    assert_eq!(store.number("SELECT latest_updated_at FROM catalog_sync_mark"), 77);
    let record = entry(2);
    for (table, field) in [
        ("media_genre", "genres"),
        ("media_tag", "tags"),
        ("media_studio", "studios"),
        ("media_relation", "relations"),
    ] {
        let item_count = u32::try_from(record[field].as_array().unwrap().len()).unwrap();
        assert!(item_count > 0, "the shared record has no {field}");
        assert_eq!(
            store.number(&format!("SELECT count(*) FROM {table}")),
            item_count,
            "{table}"
        );
    }
    let stored_weighted_score = store.number("SELECT weighted_score FROM media_entry WHERE media_type = 'ANIME'");
    assert_eq!(json!(stored_weighted_score), record["weighted_score"]);
}

#[test]
fn a_bad_file_changes_nothing() {
    let mut store = Store::new("bad-import");
    store.import(&catalog_file(1)).unwrap();

    let mut bad_score = entry(3);
    bad_score["weighted_score"] = json!(101);
    let one_entry = initial_data_manifest(&[("media_entry", 2)]);
    let good_line = record_line("media_entry", &entry(2));
    let bad_record = gzip_lines(&[
        one_entry.clone(),
        good_line.clone(),
        record_line("media_entry", &bad_score),
    ]);
    assert!(matches!(
        store.import(&bad_record),
        Err(ImportError::InvalidRecord { .. })
    ));
    let cut_short = gzip_lines(&[one_entry, good_line.clone()]);
    assert!(matches!(store.import(&cut_short), Err(ImportError::Container(_))));
    let twice = gzip_lines(&[
        initial_data_manifest(&[("media_entry", 2)]),
        good_line.clone(),
        good_line,
    ]);
    assert!(matches!(store.import(&twice), Err(ImportError::Database(_))));
    let empty = gzip_lines(&[initial_data_manifest(&[])]);
    assert!(matches!(store.import(&empty), Err(ImportError::NoMediaEntries { .. })));
    let backup: Value = serde_json::from_str(contract_fixture!("container_manifest_backup.json")).unwrap();
    assert!(matches!(
        store.import(&gzip_lines(&[backup])),
        Err(ImportError::NotInitialData { .. })
    ));

    assert_eq!(store.number("SELECT count(*) FROM media_entry"), 1);
    assert_eq!(store.number("SELECT media_id FROM media_entry"), 1);
}

#[test]
fn a_catalog_is_present_only_after_an_import() {
    let mut store = Store::new("presence");
    assert!(!has_media_entries(&store.connection).unwrap());
    store.import(&catalog_file(1)).unwrap();
    assert!(has_media_entries(&store.connection).unwrap());
}
