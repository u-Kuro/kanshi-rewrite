package com.example.kanshi.kernel

import androidx.annotation.StringRes
import com.example.kanshi.R
import com.example.kanshi.backup.backup_failure_message
import com.example.kanshi.core.CategoryRefusal
import com.example.kanshi.core.FacadeException

/** What the screens say about a refused or failed change or read. */
@StringRes
fun failure_message(failure: FacadeException): Int = when {
    failure is FacadeException.CategoryRefused && failure.refusal == CategoryRefusal.LAST_CATEGORY ->
        R.string.last_category_cannot_be_deleted
    failure is FacadeException.BackupRefused -> backup_failure_message(failure.failure)
    else -> R.string.action_failed
}
