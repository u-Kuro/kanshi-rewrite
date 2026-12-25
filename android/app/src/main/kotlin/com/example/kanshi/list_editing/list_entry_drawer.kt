package com.example.kanshi.list_editing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.R
import com.example.kanshi.core.ListStatusKind
import com.example.kanshi.core.MediaKind
import com.example.kanshi.kernel.close_button
import com.example.kanshi.kernel.labelled_text_field
import com.example.kanshi.kernel.screen_spacing

/** The draggable drawer that edits one entry's place on the list. Back or a swipe down closes it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun list_entry_drawer(opened: OpenedListEntryDrawer, holder: ListEntryDrawerStateHolder) {
    val save_notice by holder.save_notice.collectAsStateWithLifecycle()
    ModalBottomSheet(onDismissRequest = holder::close) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(screen_spacing),
            verticalArrangement = Arrangement.spacedBy(screen_spacing),
        ) {
            list_status_chips(opened, holder)
            draft_number_field(
                R.string.score_field,
                opened.stored_draft.scoreText,
                opened.edited_draft.scoreText,
            ) { typed_text -> holder.edit { it.copy(scoreText = typed_text) } }
            draft_number_field(
                progress_label(opened.media_kind),
                opened.stored_draft.progressText,
                opened.edited_draft.progressText,
            ) { typed_text -> holder.edit { it.copy(progressText = typed_text) } }
            if (opened.media_kind == MediaKind.MANGA) {
                draft_number_field(
                    R.string.volumes_field,
                    opened.stored_draft.volumesText,
                    opened.edited_draft.volumesText,
                ) { typed_text -> holder.edit { it.copy(volumesText = typed_text) } }
            }
            if (opened.check.isInvalid) {
                Text(text = stringResource(R.string.draft_invalid), color = MaterialTheme.colorScheme.error)
            }
            save_notice?.let { Text(text = stringResource(it), color = MaterialTheme.colorScheme.error) }
            Row(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
                Button(enabled = opened.check.canSave && !opened.is_saving, onClick = holder::save) {
                    Text(text = stringResource(R.string.save_entry))
                }
                close_button(holder::close)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun list_status_chips(opened: OpenedListEntryDrawer, holder: ListEntryDrawerStateHolder) {
    val chosen_status = opened.edited_draft.listStatus ?: opened.stored_draft.listStatus
    FlowRow(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
        ListStatusKind.entries.forEach { status ->
            FilterChip(
                selected = status == chosen_status,
                onClick = { holder.edit { it.copy(listStatus = status) } },
                label = { Text(text = stringResource(list_status_label(status, opened.media_kind))) },
            )
        }
    }
}

/** Shows the stored value until the user types; a newer stored value shows in an untouched field. */
@Composable
private fun draft_number_field(label: Int, stored_text: String, edited_text: String, on_type: (String) -> Unit) {
    var typed_text by remember(stored_text) { mutableStateOf(edited_text.ifEmpty { stored_text }) }
    labelled_text_field(
        label = label,
        typed_text = typed_text,
        on_type = {
            typed_text = it
            on_type(it)
        },
        modifier = Modifier.fillMaxWidth(),
        keyboard_type = KeyboardType.Decimal,
    )
}

private fun progress_label(media_kind: MediaKind?): Int = when (media_kind) {
    MediaKind.ANIME -> R.string.episodes_field
    MediaKind.MANGA -> R.string.chapters_field
    null -> R.string.progress_field
}

private fun list_status_label(status: ListStatusKind, media_kind: MediaKind?): Int {
    val is_manga = media_kind == MediaKind.MANGA
    return when (status) {
        ListStatusKind.CURRENT -> if (is_manga) R.string.list_status_reading else R.string.list_status_watching
        ListStatusKind.PLANNING -> R.string.list_status_planning
        ListStatusKind.COMPLETED -> R.string.list_status_completed
        ListStatusKind.DROPPED -> R.string.list_status_dropped
        ListStatusKind.PAUSED -> R.string.list_status_paused
        ListStatusKind.REPEATING -> if (is_manga) R.string.list_status_rereading else R.string.list_status_rewatching
    }
}
