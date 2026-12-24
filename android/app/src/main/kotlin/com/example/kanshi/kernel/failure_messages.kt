package com.example.kanshi.kernel

import androidx.annotation.StringRes
import com.example.kanshi.R
import com.example.kanshi.core.CategoryRefusal
import com.example.kanshi.core.FacadeException

/** What the screens say about a refused or failed change or read. */
@StringRes
fun failure_message(failure: FacadeException): Int =
    if (failure is FacadeException.CategoryRefused && failure.refusal == CategoryRefusal.LAST_CATEGORY) {
        R.string.last_category_cannot_be_deleted
    } else {
        R.string.action_failed
    }
