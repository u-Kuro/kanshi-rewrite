use crate::diagnostics_exports::{DiagnosticsLevel, add_diagnostics_entry};

const ENTRY_CODE: &str = "store_open";

#[test]
fn an_added_entry_is_in_the_log_text() {
    let log_text = add_diagnostics_entry(
        String::new(),
        DiagnosticsLevel::Error,
        ENTRY_CODE.to_owned(),
        String::from("the store is busy"),
        1_800_000_000_000,
    );
    assert!(log_text.contains(ENTRY_CODE));
}
