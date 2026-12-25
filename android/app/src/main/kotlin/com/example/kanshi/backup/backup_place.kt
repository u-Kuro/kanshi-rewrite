package com.example.kanshi.backup

/** Where backups go and come from. The addresses are the ones the system pickers give. */
interface BackupPlace {
    fun has_folder(): Boolean

    /** The folder stays chosen across restarts. */
    fun choose_folder(folder_address: String)

    /** False when the backup could not be written. */
    fun save_backup(): Boolean

    /** Throws `FacadeException`, and the store is then unchanged. */
    fun restore_backup(file_address: String)
}
