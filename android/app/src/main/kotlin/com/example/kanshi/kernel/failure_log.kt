package com.example.kanshi.kernel

/** The one place failures are reported. The application installs the sink, so no slice names another. */
object FailureLog {
    @Volatile
    var sink: (code: String, failure: Throwable) -> Unit = { _, _ -> }

    fun report_failure(code: String, failure: Throwable) = sink(code, failure)
}
