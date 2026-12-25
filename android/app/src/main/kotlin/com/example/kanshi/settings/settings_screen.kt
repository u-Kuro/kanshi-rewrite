package com.example.kanshi.settings

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.R
import com.example.kanshi.core.ColorSchemeChoice
import com.example.kanshi.kernel.CoreRunner
import com.example.kanshi.kernel.FILL_REMAINING_WEIGHT
import com.example.kanshi.kernel.first_read_indicator
import com.example.kanshi.kernel.screen_header
import com.example.kanshi.kernel.screen_spacing
import com.example.kanshi.kernel.spaced_lazy_column

private const val ANY_FILE_TYPE = "*/*"

/** The settings the app owns, and the backup actions. */
@Composable
fun settings_screen(holder: SettingsStateHolder, runner: CoreRunner, on_close: () -> Unit) {
    val ui_state by holder.state.collectAsStateWithLifecycle()
    // Registered outside the list, so that a result still arrives when its row has scrolled away.
    val folder_picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { chosen ->
        chosen?.let { holder.choose_backup_folder(it.toString()) }
    }
    val backup_picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { chosen ->
        chosen?.let { holder.restore_backup(it.toString()) }
    }
    Column(modifier = Modifier.fillMaxSize()) {
        screen_header(R.string.settings, on_close)
        val settings = ui_state.settings
        if (settings == null) {
            first_read_indicator(runner)
        } else {
            spaced_lazy_column {
                item { color_scheme_chips(settings.colorScheme, holder::choose_color_scheme) }
                item { switch_row(R.string.auto_update_setting, settings.autoUpdate, holder::set_auto_update) }
                item {
                    back_up_data_row(
                        is_on = settings.autoExport,
                        has_folder = ui_state.has_backup_folder,
                        on_choose_folder = { folder_picker.launch(null) },
                        on_change = holder::set_back_up_data,
                    )
                }
                if (ui_state.is_backup_save_failed) {
                    item {
                        Text(
                            text = stringResource(R.string.backup_save_failed),
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                }
                item {
                    TextButton(onClick = { backup_picker.launch(arrayOf(ANY_FILE_TYPE)) }) {
                        Text(text = stringResource(R.string.restore_backup))
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun color_scheme_chips(chosen: ColorSchemeChoice, on_choose: (ColorSchemeChoice) -> Unit) {
    Column {
        Text(text = stringResource(R.string.color_scheme_setting), style = MaterialTheme.typography.titleMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
            ColorSchemeChoice.entries.forEach { choice ->
                FilterChip(
                    selected = choice == chosen,
                    onClick = { on_choose(choice) },
                    label = { Text(text = stringResource(color_scheme_label(choice))) },
                )
            }
        }
    }
}

/** The label on the left, the switch on the right, and what belongs beside the switch. */
@Composable
private fun switch_row(
    label: Int,
    is_on: Boolean,
    on_change: (Boolean) -> Unit,
    beside_switch: @Composable () -> Unit = {},
) {
    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(text = stringResource(label), modifier = Modifier.weight(FILL_REMAINING_WEIGHT))
        beside_switch()
        Switch(checked = is_on, onCheckedChange = on_change)
    }
}

/** Without a folder, turning it on asks for one. */
@Composable
private fun back_up_data_row(
    is_on: Boolean,
    has_folder: Boolean,
    on_choose_folder: () -> Unit,
    on_change: (Boolean) -> Unit,
) {
    switch_row(
        label = if (has_folder) R.string.back_up_data else R.string.choose_backup_folder,
        is_on = is_on && has_folder,
        on_change = { is_turned_on ->
            if (is_turned_on && !has_folder) on_choose_folder() else on_change(is_turned_on)
        },
    ) {
        if (has_folder) {
            IconButton(onClick = on_choose_folder) {
                Icon(
                    painter = painterResource(R.drawable.ic_folder),
                    contentDescription = stringResource(R.string.change_backup_folder),
                )
            }
        }
    }
}

private fun color_scheme_label(choice: ColorSchemeChoice): Int = when (choice) {
    ColorSchemeChoice.SYSTEM -> R.string.color_scheme_system
    ColorSchemeChoice.LIGHT -> R.string.color_scheme_light
    ColorSchemeChoice.DARK -> R.string.color_scheme_dark
}
