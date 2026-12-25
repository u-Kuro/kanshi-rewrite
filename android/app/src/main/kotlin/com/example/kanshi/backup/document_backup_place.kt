package com.example.kanshi.backup

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Log
import com.example.kanshi.BuildConfig
import com.example.kanshi.core.FacadeException
import com.example.kanshi.core.KanshiCoreInterface
import java.io.File
import java.io.IOException

private const val LOG_TAG = "backup"
private const val BACKUP_FILE_NAME = "kanshi_backup.gzip"
private const val PENDING_BACKUP_FILE_NAME = "$BACKUP_FILE_NAME.pending"
private const val RESTORE_FILE_NAME = "restored_backup.gzip"
private const val BACKUP_MIME_TYPE = "application/octet-stream"
private const val FOLDER_ACCESS_FLAGS =
    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
private const val DOCUMENT_ID_COLUMN = 0
private const val DOCUMENT_NAME_COLUMN = 1

/**
 * Backups in a folder of the system's file picker. The one persisted grant is the chosen folder,
 * so the app stores nothing of its own about it.
 */
class DocumentBackupPlace(
    private val context: Context,
    private val core: KanshiCoreInterface,
) : BackupPlace {
    private val resolver = context.contentResolver

    override fun has_folder(): Boolean = chosen_folder() != null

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
        val folder = chosen_folder() ?: return false
        val staged = File(context.cacheDir, BACKUP_FILE_NAME)
        return try {
            core.exportBackup(staged.path, BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE.toULong())
            replace_backup(folder, staged)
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

    private fun chosen_folder(): Uri? = resolver.persistedUriPermissions.firstOrNull { it.isWritePermission }?.uri

    /** The new file is whole before the old one goes, so a stop at any point leaves one whole backup. */
    private fun replace_backup(folder: Uri, staged: File) {
        finish_interrupted_save(folder)
        val folder_id = DocumentsContract.getTreeDocumentId(folder)
        val folder_document = DocumentsContract.buildDocumentUriUsingTree(folder, folder_id)
        val pending = DocumentsContract
            .createDocument(resolver, folder_document, BACKUP_MIME_TYPE, PENDING_BACKUP_FILE_NAME)
            ?: throw IOException("the folder took no new file")
        val written = resolver.openOutputStream(pending) ?: throw IOException("the new file cannot be written")
        written.use { output -> staged.inputStream().use { input -> input.copyTo(output) } }
        find_document(folder, BACKUP_FILE_NAME)?.let { DocumentsContract.deleteDocument(resolver, it) }
        rename_to_backup(folder, pending)
    }

    /** A pending file with no backup beside it is the one a save wrote before it stopped. */
    private fun finish_interrupted_save(folder: Uri) {
        val pending = find_document(folder, PENDING_BACKUP_FILE_NAME) ?: return
        if (find_document(folder, BACKUP_FILE_NAME) == null) {
            rename_to_backup(folder, pending)
        } else {
            DocumentsContract.deleteDocument(resolver, pending)
        }
    }

    private fun rename_to_backup(folder: Uri, document: Uri) {
        DocumentsContract.renameDocument(resolver, document, BACKUP_FILE_NAME)
        // The return value is null both for a failure and for an unchanged document id.
        if (find_document(folder, BACKUP_FILE_NAME) == null) throw IOException("the new file kept its name")
    }

    private fun find_document(folder: Uri, file_name: String): Uri? {
        val children = DocumentsContract
            .buildChildDocumentsUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder))
        val columns = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        )
        return resolver.query(children, columns, null, null, null)?.use { rows ->
            generateSequence { rows.takeIf { it.moveToNext() } }
                .firstOrNull { it.getString(DOCUMENT_NAME_COLUMN) == file_name }
                ?.let { DocumentsContract.buildDocumentUriUsingTree(folder, it.getString(DOCUMENT_ID_COLUMN)) }
        }
    }

    private fun not_saved(failure: Exception): Boolean {
        Log.w(LOG_TAG, "the backup was not saved", failure)
        return false
    }

    private fun unreadable(failure: Exception): Nothing = throw FacadeException.FileUnreadable(failure.toString())
}
