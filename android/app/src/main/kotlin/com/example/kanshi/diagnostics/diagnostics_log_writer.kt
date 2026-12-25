package com.example.kanshi.diagnostics

import com.example.kanshi.core.DiagnosticsLevel
import com.example.kanshi.core.addDiagnosticsEntry
import com.example.kanshi.core.diagnosticsFileNames
import com.example.kanshi.kernel.DocumentFolder
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit

private const val CRASH_CODE = "crash"
private const val CRASH_WRITE_WAIT_SECONDS = 2L

/**
 * Diagnostics mode: failures go to a log in the chosen folder, only while that folder holds the
 * switch file, which is looked for at every failure. One thread does all the writing, so two
 * entries never replace the log at once.
 */
class DiagnosticsLogWriter(private val document_folder: DocumentFolder) {
    private val writer_thread = Executors.newSingleThreadExecutor()

    /** A failed write stays in the returned future: a broken log has no safer place to be reported to. */
    fun record_failure(code: String, failure: Throwable): Future<*> {
        val failed_at_milliseconds = System.currentTimeMillis()
        return writer_thread.submit { write_entry(code, failure.stackTraceToString(), failed_at_milliseconds) }
    }

    /** A crash is written before the process goes on to die. */
    fun record_crashes() {
        val next_handler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { crashed_thread, failure ->
            try {
                record_failure(CRASH_CODE, failure).get(CRASH_WRITE_WAIT_SECONDS, TimeUnit.SECONDS)
            } finally {
                next_handler?.uncaughtException(crashed_thread, failure)
            }
        }
    }

    private fun write_entry(code: String, message: String, failed_at_milliseconds: Long) {
        val folder = document_folder.chosen_folder() ?: return
        val file_names = diagnosticsFileNames()
        if (document_folder.find_document(folder, file_names.switchFileName) == null) return
        val log_text = addDiagnosticsEntry(
            document_folder.read_text(folder, file_names.logFileName).orEmpty(),
            DiagnosticsLevel.ERROR,
            code,
            message,
            failed_at_milliseconds.toULong(),
        )
        document_folder.replace_document(folder, file_names.logFileName) { it.write(log_text.toByteArray()) }
    }
}
