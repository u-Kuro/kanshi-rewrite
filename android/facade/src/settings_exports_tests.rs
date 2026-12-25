use crate::core_facade::KanshiCore;
use crate::settings_exports::{AppSettings, ColorSchemeChoice};
use crate::test_support::ScratchDirectory;

#[test]
fn saved_settings_outlive_the_store_handle() {
    let scratch = ScratchDirectory::new("settings");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let defaults = core.read_app_settings().unwrap();
    assert_eq!(
        defaults,
        AppSettings {
            color_scheme: ColorSchemeChoice::System,
            auto_update: true,
            auto_export: false,
        }
    );
    let changed = AppSettings {
        color_scheme: ColorSchemeChoice::Dark,
        auto_update: false,
        auto_export: true,
    };
    core.save_app_settings(changed).unwrap();
    drop(core);
    let reopened = KanshiCore::open(scratch.file("store.db")).unwrap();
    assert_eq!(reopened.read_app_settings().unwrap(), changed);
}
