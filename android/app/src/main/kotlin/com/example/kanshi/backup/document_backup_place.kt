package com.example.kanshi.backup

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.example.kanshi.BuildConfig
import com.example.kanshi.core.FacadeException
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.kernel.DocumentFolder
import com.example.kanshi.kernel.FailureLog
import java.io.File
import java.io.IOException

private const val FAILURE_CODE = "backup"
private const val BACKUP_FILE_NAME = "kanshi_backup.gzip"
private const val RESTORE_FILE_NAME = "restored_backup.gzip"
private const val FOLDER_ACCESS_FLAGS =
    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

/** Backups in a folder of the system's file picker. */
class DocumentBackupPlace(
    private val context: Context,
    private val core: KanshiCoreInterface,
) : BackupPlace {
    private val resolver = context.contentResolver
    private val document_folder = DocumentFolder(resolver)

    override fun has_folder(): Boolean = document_folder.chosen_folder() != null

    override fun choose_folder(folder_address: String) {
        val chosen = Uri.parse(folder_address)
        try {
            resolver.takePersistableUriPermission(chosen, FOLDER_ACCESS_FLAGS)
        } catch (refusal: SecurityException) {
            unreadable(refusal)
        }
        resolver.persistedUriPermissions
            .filter { it.uri != chosen }
            .forEach { resolver.releasePersistableUriPermission(it.uri, FOLDER_ACCESS_FLAGS) }
    }

    override fun save_backup(): Boolean {
        val folder = document_folder.chosen_folder() ?: return false
        val staged = File(context.cacheDir, BACKUP_FILE_NAME)
        return try {
            core.exportBackup(staged.path, BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE.toULong())
            document_folder.replace_document(folder, BACKUP_FILE_NAME) { output ->
                staged.inputStream().use { input -> input.copyTo(output) }
            }
            true
        } catch (failure: FacadeException) {
            not_saved(failure)
        } catch (failure: IOException) {
            not_saved(failure)
        } catch (failure: SecurityException) {
            not_saved(failure)
        } catch (failure: IllegalArgumentException) {
            // A folder that was deleted or unmounted since it was chosen.
            not_saved(failure)
        } finally {
            staged.delete()
        }
    }

    override fun restore_backup(file_address: String) {
        val staged = File(context.cacheDir, RESTORE_FILE_NAME)
        try {
            val chosen = resolver.openInputStream(Uri.parse(file_address))
                ?: throw IOException("the file cannot be opened")
            chosen.use { input -> staged.outputStream().use { output -> input.copyTo(output) } }
            core.restoreBackup(staged.path)
        } catch (failure: IOException) {
            unreadable(failure)
        } catch (failure: SecurityException) {
            unreadable(failure)
        } finally {
            staged.delete()
        }
    }

    private fun not_saved(failure: Exception): Boolean {
        FailureLog.report_failure(FAILURE_CODE, failure)
        return false
    }

    private fun unreadable(failure: Exception): Nothing = throw FacadeException.FileUnreadable(failure.toString())
}
