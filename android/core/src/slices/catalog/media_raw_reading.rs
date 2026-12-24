//! Tolerant reads of an `AniList` answer: a missing or wrong value reads as nothing.
use serde::Deserialize;
use serde_json::Value;

/// An enum text `AniList` added after this build, reported so a later update can learn it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnrecognizedValue {
    pub field_name: &'static str,
    pub raw_text: String,
}

pub(super) fn parsed<'raw, Parsed: Deserialize<'raw>>(raw_value: &'raw Value) -> Option<Parsed> {
    Parsed::deserialize(raw_value).ok()
}

pub(super) fn read_field<'raw, Parsed: Deserialize<'raw>>(
    raw_object: Option<&'raw Value>,
    field_name: &str,
) -> Option<Parsed> {
    raw_object?.get(field_name).and_then(parsed)
}

pub(super) fn list_or_empty(raw_value: Option<&Value>) -> &[Value] {
    raw_value.and_then(Value::as_array).map_or(&[], Vec::as_slice)
}

/// A text the enum does not know becomes `unrecognized` and is recorded; anything but a text reads as nothing.
pub(super) fn read_enum<'raw, Known: Deserialize<'raw>>(
    raw_object: &'raw Value,
    field_name: &'static str,
    unrecognized: Known,
    unrecognized_values: &mut Vec<UnrecognizedValue>,
) -> Option<Known> {
    let raw_value = raw_object.get(field_name)?;
    let raw_text = raw_value.as_str()?;
    Some(parsed(raw_value).unwrap_or_else(|| {
        unrecognized_values.push(UnrecognizedValue {
            field_name,
            raw_text: raw_text.to_owned(),
        });
        unrecognized
    }))
}
