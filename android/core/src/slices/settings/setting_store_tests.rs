use super::{ColorScheme, SettingEntry, read_setting_entries, replace_setting_entries};
use crate::test_support::{ScratchDirectory, open_scratch_store};

#[test]
fn a_replaced_set_of_settings_is_the_stored_one() {
    let scratch = ScratchDirectory::new("settings");
    let mut connection = open_scratch_store(&scratch);
    let first = [SettingEntry::AutoExport(true)];
    let second = [
        SettingEntry::AutoUpdate(false),
        SettingEntry::ColorScheme(ColorScheme::Dark),
    ];
    for entries in [first.as_slice(), second.as_slice()] {
        let transaction = connection.transaction().unwrap();
        replace_setting_entries(&transaction, entries).unwrap();
        transaction.commit().unwrap();
        assert_eq!(read_setting_entries(&connection).unwrap(), entries);
    }
}
