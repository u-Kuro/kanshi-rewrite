package com.example.kanshi.backup

import androidx.annotation.StringRes
import com.example.kanshi.R
import com.example.kanshi.core.BackupFailure

/** Why Restore Backup was refused, in the web's words. */
@StringRes
fun backup_failure_message(failure: BackupFailure): Int = when (failure) {
    BackupFailure.NOT_A_BACKUP -> R.string.backup_failure_not_a_backup
    BackupFailure.DAMAGED -> R.string.backup_failure_damaged
    BackupFailure.INCOMPLETE -> R.string.backup_failure_incomplete
    BackupFailure.NEWER_VERSION -> R.string.backup_failure_newer_version
    BackupFailure.UNKNOWN_RECORDS -> R.string.backup_failure_unknown_records
    BackupFailure.REPEATED_ITEM -> R.string.backup_failure_repeated_item
    BackupFailure.TOO_FEW_CATEGORIES -> R.string.backup_failure_too_few_categories
    BackupFailure.UNEXPECTED -> R.string.backup_failure_unexpected
}
