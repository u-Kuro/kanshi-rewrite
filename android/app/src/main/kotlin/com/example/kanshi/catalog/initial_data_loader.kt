package com.example.kanshi.catalog

import com.example.kanshi.core.FacadeException
import com.example.kanshi.core.KanshiCoreInterface
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/** The newest data release of the project. */
const val RELEASE_INITIAL_DATA_URL =
    "https://github.com/u-kuro/Kanshi-Anime-Recommender/releases/latest/download/initial_data.gzip"

/** A download that brings no answer or no further bytes for this long is given up. */
private const val DOWNLOAD_STALL_TIMEOUT_MILLISECONDS = 45_000
private const val DOWNLOADED_FILE_NAME = "initial_data.gzip"

data class FailedSource(val source_url: String, val failure: Exception)

sealed interface CatalogLoad {
    data object AlreadyPresent : CatalogLoad

    data class Loaded(val source_url: String) : CatalogLoad

    data class Unavailable(val failed_sources: List<FailedSource>) : CatalogLoad
}

/** Fills an empty catalog from the first of `source_urls`, in order, that gives usable initial data. */
class InitialDataLoader(
    private val core: KanshiCoreInterface,
    private val download_directory: File,
    private val source_urls: List<String>,
) {
    private val loading_lock = Any()

    /** Waits on the network and the disk, so call it off the screen's thread. */
    fun load_if_missing(): CatalogLoad = synchronized(loading_lock) {
        if (core.hasCatalog()) CatalogLoad.AlreadyPresent else load_from_sources()
    }

    private fun load_from_sources(): CatalogLoad {
        val failed_sources = mutableListOf<FailedSource>()
        for (source_url in source_urls) {
            val failure = failure_of(source_url) ?: return CatalogLoad.Loaded(source_url)
            failed_sources += FailedSource(source_url, failure)
        }
        return CatalogLoad.Unavailable(failed_sources)
    }

    private fun failure_of(source_url: String): Exception? = try {
        load_from(source_url)
        null
    } catch (download_failure: IOException) {
        download_failure
    } catch (malformed_address: IllegalArgumentException) {
        malformed_address
    } catch (refused_file: FacadeException) {
        refused_file
    }

    /** The import is one transaction, so a file that stops short or is wrong changes nothing. */
    private fun load_from(source_url: String) {
        val downloaded_file = File(download_directory, DOWNLOADED_FILE_NAME)
        try {
            download(source_url, downloaded_file)
            core.importInitialData(downloaded_file.path)
        } finally {
            downloaded_file.delete()
        }
    }

    private fun download(source_url: String, target_file: File) {
        val connection = URI.create(source_url).toURL().openConnection() as HttpURLConnection
        connection.connectTimeout = DOWNLOAD_STALL_TIMEOUT_MILLISECONDS
        connection.readTimeout = DOWNLOAD_STALL_TIMEOUT_MILLISECONDS
        try {
            val status_code = connection.responseCode
            if (status_code != HttpURLConnection.HTTP_OK) {
                throw IOException("the server answered $status_code")
            }
            connection.inputStream.use { answered_bytes ->
                target_file.outputStream().use { file_bytes -> answered_bytes.copyTo(file_bytes) }
            }
        } finally {
            connection.disconnect()
        }
    }
}
