package com.example.kanshi

import android.app.Application
import android.util.Log
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.annotation.ExperimentalCoilApi
import coil3.network.DeDupeConcurrentRequestStrategy
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import com.example.kanshi.account.KeystoreTokenVault
import com.example.kanshi.catalog.InitialDataLoader
import com.example.kanshi.core.AccountSignIn
import com.example.kanshi.core.KanshiCore
import com.example.kanshi.core.ListSaving
import com.example.kanshi.diagnostics.DiagnosticsLogWriter
import com.example.kanshi.kernel.DocumentFolder
import com.example.kanshi.kernel.FailureLog
import com.example.kanshi.kernel.HttpTransport
import com.example.kanshi.kernel.SystemClock
import java.io.File

private const val DATABASE_FILE_NAME = "kanshi.sqlite"

class KanshiApplication : Application(), SingletonImageLoader.Factory {
    private val core_lock = Any()
    private var opened_core: KanshiCore? = null

    /** One for the process, so that two screens never download into the same file at once. */
    val initial_data_loader by lazy {
        InitialDataLoader(open_core(), cacheDir, listOf(getString(R.string.initial_data_url)))
    }

    private val transport = HttpTransport()
    private val platform_clock = SystemClock()
    private val token_vault = KeystoreTokenVault()
    val account_sign_in by lazy { AccountSignIn(open_core(), transport, platform_clock, token_vault) }

    /** One for the process, so that edits close together are checked once. */
    val list_saving by lazy { ListSaving(open_core(), transport, platform_clock, token_vault) }

    override fun onCreate() {
        super.onCreate()
        val diagnostics_log_writer = DiagnosticsLogWriter(DocumentFolder(contentResolver))
        diagnostics_log_writer.record_crashes()
        FailureLog.sink = { code, failure ->
            // Release builds write nothing to logcat.
            if (BuildConfig.DEBUG) Log.w(code, failure)
            diagnostics_log_writer.record_failure(code, failure)
        }
    }

    /**
     * The one core of the process, opened by the first caller and kept open, because a second handle
     * would not share its lock. A failed open is not remembered, so the next call tries again.
     * It reads the disk, so call it off the screen's thread.
     */
    fun open_core(): KanshiCore = synchronized(core_lock) {
        opened_core ?: KanshiCore.open(File(filesDir, DATABASE_FILE_NAME).path).also { opened_core = it }
    }

    /** A cover asked for again while it is still downloading waits for that download, then reads the disk cache. */
    @OptIn(ExperimentalCoilApi::class)
    override fun newImageLoader(context: PlatformContext): ImageLoader = ImageLoader.Builder(context)
        .components {
            add(OkHttpNetworkFetcherFactory(concurrentRequestStrategy = { DeDupeConcurrentRequestStrategy() }))
        }
        .build()
}
