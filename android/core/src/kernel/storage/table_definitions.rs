//! Column and table definitions shared by the slices that own tables.
use crate::kernel::contracts::PERCENT_SCALE_MAXIMUM;

const MEDIA_ID_MINIMUM: u32 = 1;

#[must_use]
pub fn integer_between(column: &str, minimum: u32, maximum: u32) -> String {
    format!("{column} INTEGER CHECK ({column} BETWEEN {minimum} AND {maximum})")
}

#[must_use]
pub fn media_id_column(column: &str) -> String {
    integer_between(column, MEDIA_ID_MINIMUM, u32::MAX)
}

#[must_use]
pub fn text(column: &str) -> String {
    format!("{column} TEXT CHECK (length({column}) > 0)")
}

#[must_use]
pub fn one_of(column: &str, wire_names: &[&str]) -> String {
    format!("{column} TEXT CHECK ({column} IN ('{}'))", wire_names.join("', '"))
}

#[must_use]
pub fn required(column_definition: String) -> String {
    column_definition + " NOT NULL"
}

#[must_use]
pub fn strict_table(table: &str, definitions: &[String]) -> String {
    format!("CREATE TABLE {table} ({}) STRICT;", definitions.join(", "))
}

#[must_use]
pub fn json_text(column: &str) -> String {
    format!("{column} TEXT CHECK (json_valid({column}))")
}

#[must_use]
pub fn count(column: &str) -> String {
    integer_between(column, 0, u32::MAX)
}

#[must_use]
pub fn real(column: &str) -> String {
    format!("{column} REAL")
}

#[must_use]
pub fn percent(column: &str) -> String {
    integer_between(column, 0, u32::from(PERCENT_SCALE_MAXIMUM))
}

#[must_use]
pub fn timestamp(column: &str) -> String {
    format!("{column} INTEGER NOT NULL CHECK ({column} >= 0)")
}
