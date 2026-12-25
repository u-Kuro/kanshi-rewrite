package com.example.kanshi.settings

import com.example.kanshi.backup.BackupPlace
import com.example.kanshi.core.AppSettings
import com.example.kanshi.core.ColorSchemeChoice
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.kernel.CoreRunner
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class SettingsUiState(
    /** Null until the first read returns. */
    val settings: AppSettings? = null,
    val has_backup_folder: Boolean = false,
    val is_backup_save_failed: Boolean = false,
)

/** The state of the settings screen. `on_restored` runs after a restore replaced the stored data. */
class SettingsStateHolder(
    private val core: KanshiCoreInterface,
    private val runner: CoreRunner,
    private val backup_place: BackupPlace,
    private val on_restored: () -> Unit,
) {
    private val mutable_state = MutableStateFlow(SettingsUiState())
    val state: StateFlow<SettingsUiState> = mutable_state.asStateFlow()

    fun load() {
        show_stored_after {}
    }

    fun choose_color_scheme(color_scheme: ColorSchemeChoice) {
        change_settings { it.copy(colorScheme = color_scheme) }
    }

    fun set_auto_update(is_enabled: Boolean) {
        change_settings { it.copy(autoUpdate = is_enabled) }
    }

    /** Turning it on writes a backup at once. */
    fun set_back_up_data(is_enabled: Boolean) {
        change_settings { it.copy(autoExport = is_enabled) }
        if (is_enabled) {
            runner.launch(backup_place::save_backup) { is_saved ->
                mutable_state.update { it.copy(is_backup_save_failed = !is_saved) }
            }
        }
    }

    /** Choosing a folder turns Back Up Data on. */
    fun choose_backup_folder(folder_address: String) {
        show_stored_after { backup_place.choose_folder(folder_address) }
        set_back_up_data(true)
    }

    fun restore_backup(file_address: String) {
        show_stored_after(on_restored) { backup_place.restore_backup(file_address) }
    }

    private fun change_settings(change: (AppSettings) -> AppSettings) {
        show_stored_after { core.saveAppSettings(change(core.readAppSettings())) }
    }

    /** Runs `change` on the core's thread, then shows what the store holds. */
    private fun show_stored_after(on_shown: () -> Unit = {}, change: () -> Unit) {
        runner.launch({
            change()
            core.readAppSettings() to backup_place.has_folder()
        }) { (settings, has_folder) ->
            mutable_state.update { it.copy(settings = settings, has_backup_folder = has_folder) }
            on_shown()
        }
    }
}
