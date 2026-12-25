package com.example.kanshi.kernel

import android.content.ContentResolver
import android.net.Uri
import android.provider.DocumentsContract
import java.io.IOException
import java.io.OutputStream

// Any other type lets a provider add an extension to the name.
private const val DOCUMENT_MIME_TYPE = "application/octet-stream"
private const val PENDING_SUFFIX = ".pending"
private const val DOCUMENT_ID_COLUMN = 0
private const val DOCUMENT_NAME_COLUMN = 1

/**
 * The files of the one folder the user chose in the system's file picker. A file is replaced as a
 * whole: the new one is complete before the old one goes, so a stop leaves one whole file.
 */
class DocumentFolder(private val resolver: ContentResolver) {
    /** The one persisted grant is the chosen folder, so the app stores nothing of its own about it. */
    fun chosen_folder(): Uri? = resolver.persistedUriPermissions.firstOrNull { it.isWritePermission }?.uri

    fun find_document(folder: Uri, file_name: String): Uri? {
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(folder, tree_id(folder))
        val columns = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        )
        return resolver.query(children, columns, null, null, null)?.use { rows ->
            generateSequence { rows.takeIf { it.moveToNext() } }
                .firstOrNull { it.getString(DOCUMENT_NAME_COLUMN) == file_name }
                ?.let { document_address(folder, it.getString(DOCUMENT_ID_COLUMN)) }
        }
    }

    /** Null when the folder has no such file. */
    fun read_text(folder: Uri, file_name: String): String? {
        finish_interrupted_replace(folder, file_name)
        val document = find_document(folder, file_name) ?: return null
        val stored = resolver.openInputStream(document) ?: throw IOException("the file cannot be read")
        return stored.bufferedReader().use { it.readText() }
    }

    fun replace_document(folder: Uri, file_name: String, write: (OutputStream) -> Unit) {
        finish_interrupted_replace(folder, file_name)
        val folder_document = document_address(folder, tree_id(folder))
        val pending = DocumentsContract
            .createDocument(resolver, folder_document, DOCUMENT_MIME_TYPE, pending_name(file_name))
            ?: throw IOException("the folder took no new file")
        val written = resolver.openOutputStream(pending) ?: throw IOException("the new file cannot be written")
        written.use(write)
        find_document(folder, file_name)?.let { DocumentsContract.deleteDocument(resolver, it) }
        rename_document(folder, pending, file_name)
    }

    /** A pending file with no whole file beside it is the one a replace wrote before it stopped. */
    private fun finish_interrupted_replace(folder: Uri, file_name: String) {
        val pending = find_document(folder, pending_name(file_name)) ?: return
        if (find_document(folder, file_name) == null) {
            rename_document(folder, pending, file_name)
        } else {
            DocumentsContract.deleteDocument(resolver, pending)
        }
    }

    private fun rename_document(folder: Uri, document: Uri, file_name: String) {
        DocumentsContract.renameDocument(resolver, document, file_name)
        // The return value is null both for a failure and for an unchanged document id.
        if (find_document(folder, file_name) == null) throw IOException("the new file kept its name")
    }

    private fun pending_name(file_name: String): String = file_name + PENDING_SUFFIX

    private fun tree_id(folder: Uri): String = DocumentsContract.getTreeDocumentId(folder)

    private fun document_address(folder: Uri, document_id: String): Uri =
        DocumentsContract.buildDocumentUriUsingTree(folder, document_id)
}
