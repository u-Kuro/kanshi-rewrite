use rusqlite::{Connection, Transaction, TransactionBehavior};

/// Runs `work` in one `BEGIN IMMEDIATE` transaction: everything it wrote is committed, or nothing is.
///
/// # Errors
/// The error of `work`, or of beginning or committing the transaction.
pub fn run_write_transaction<Output, Failure: From<rusqlite::Error>>(
    connection: &mut Connection,
    work: impl FnOnce(&Transaction<'_>) -> Result<Output, Failure>,
) -> Result<Output, Failure> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    // Leaving early drops the transaction, which rolls it back.
    let output = work(&transaction)?;
    transaction.commit()?;
    Ok(output)
}
