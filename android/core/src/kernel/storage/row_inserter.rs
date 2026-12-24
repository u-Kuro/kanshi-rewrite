//! Inserts rows named column by column; the statement is prepared once, from the first row.
use rusqlite::{Statement, ToSql, Transaction, params_from_iter};

pub struct RowInserter<'transaction> {
    transaction: &'transaction Transaction<'transaction>,
    table: &'static str,
    statement: Option<Statement<'transaction>>,
}

impl<'transaction> RowInserter<'transaction> {
    #[must_use]
    pub fn new(transaction: &'transaction Transaction<'transaction>, table: &'static str) -> Self {
        Self {
            transaction,
            table,
            statement: None,
        }
    }

    /// Every row of one inserter must name the same columns in the same order.
    ///
    /// # Errors
    /// `SQLite` refuses the row.
    pub fn insert(&mut self, row: &[(&str, &dyn ToSql)]) -> rusqlite::Result<()> {
        let statement = match &mut self.statement {
            Some(statement) => statement,
            empty => {
                let columns: Vec<&str> = row.iter().map(|(column, _)| *column).collect();
                let places = vec!["?"; columns.len()].join(", ");
                let sql = format!("INSERT INTO {} ({}) VALUES ({places})", self.table, columns.join(", "));
                empty.insert(self.transaction.prepare(&sql)?)
            }
        };
        statement.execute(params_from_iter(row.iter().map(|(_, value)| value)))?;
        Ok(())
    }
}
