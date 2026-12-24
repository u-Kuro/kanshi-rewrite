//! A record kept as JSON text in one column. Reading parses it with the record type, so a bad text never gets through.
use rusqlite::ToSql;
use rusqlite::types::{FromSql, FromSqlResult, ToSqlOutput, ValueRef};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::kernel::contracts::unreadable_column;

pub struct JsonColumn<Content>(pub Content);

impl<Content: Serialize> ToSql for JsonColumn<Content> {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        serde_json::to_string(&self.0)
            .map(ToSqlOutput::from)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
    }
}

impl<Content: DeserializeOwned> FromSql for JsonColumn<Content> {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        serde_json::from_str(value.as_str()?)
            .map(Self)
            .map_err(unreadable_column)
    }
}
