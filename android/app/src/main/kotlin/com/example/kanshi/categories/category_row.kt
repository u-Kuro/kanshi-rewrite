package com.example.kanshi.categories

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.example.kanshi.R
import com.example.kanshi.core.CategoryHiddenMode
import com.example.kanshi.core.CategoryListItem
import com.example.kanshi.kernel.screen_spacing
import com.example.kanshi.media_list.MediaListViewModel

private enum class CategoryRowMode {
    VIEWING,
    RENAMING,
    REORDERING,
    CONFIRMING_DELETE,
    CONFIRMING_UNHIDE,
}

/** One category: its name and, when open, the actions of the step it is in. */
@Composable
fun category_row(
    category: CategoryListItem,
    is_open: Boolean,
    can_undo_unhide: Boolean,
    view_model: MediaListViewModel,
    on_toggle: () -> Unit,
) {
    var row_mode by rememberSaveable { mutableStateOf(CategoryRowMode.VIEWING) }
    val return_to_viewing = { row_mode = CategoryRowMode.VIEWING }
    Column(modifier = Modifier.fillMaxWidth()) {
        Text(
            text = category.name,
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.fillMaxWidth()
                .clickable {
                    // A row that is opened again starts at its first step, not at a half-done one.
                    return_to_viewing()
                    on_toggle()
                }
                .padding(screen_spacing),
        )
        if (is_open) {
            when (row_mode) {
                CategoryRowMode.VIEWING -> {
                    category_actions(category, view_model.category_changes) { row_mode = it }
                    hidden_entry_controls(category, can_undo_unhide, view_model.hidden_media_changes) { row_mode = it }
                }
                CategoryRowMode.RENAMING -> {
                    category_name_form(category.name, R.string.save_entry) { typed_name ->
                        view_model.category_changes.rename_category(category.categoryId, typed_name)
                        return_to_viewing()
                    }
                    row_buttons { row_button(R.string.cancel_action, on_press = return_to_viewing) }
                }
                CategoryRowMode.REORDERING -> row_buttons {
                    row_button(R.string.move_category_up) {
                        view_model.category_changes.move_category(category.categoryId, CategoryMove.EARLIER)
                    }
                    row_button(R.string.move_category_down) {
                        view_model.category_changes.move_category(category.categoryId, CategoryMove.LATER)
                    }
                    row_button(R.string.finish_reordering, on_press = return_to_viewing)
                }
                CategoryRowMode.CONFIRMING_DELETE -> confirmation_buttons(R.string.delete_category, return_to_viewing) {
                    view_model.category_changes.delete_category(category.categoryId)
                }
                CategoryRowMode.CONFIRMING_UNHIDE ->
                    confirmation_buttons(R.string.unhide_all_in_category, return_to_viewing) {
                        view_model.hidden_media_changes.unhide_all_in_category(category.categoryId)
                    }
            }
        }
    }
}

@Composable
private fun category_actions(
    category: CategoryListItem,
    category_changes: CategoryChanges,
    on_mode: (CategoryRowMode) -> Unit,
) {
    val copy_name = "${category.name} ${stringResource(R.string.copy_category)}"
    row_buttons {
        row_button(R.string.rename_category) { on_mode(CategoryRowMode.RENAMING) }
        row_button(R.string.reorder_categories) { on_mode(CategoryRowMode.REORDERING) }
        row_button(R.string.copy_category) { category_changes.copy_category(category.categoryId, copy_name) }
        row_button(R.string.delete_category) { on_mode(CategoryRowMode.CONFIRMING_DELETE) }
    }
}

@Composable
private fun hidden_entry_controls(
    category: CategoryListItem,
    can_undo_unhide: Boolean,
    hidden_media_changes: HiddenMediaChanges,
    on_mode: (CategoryRowMode) -> Unit,
) {
    row_buttons {
        CategoryHiddenMode.entries.forEach { offered_mode ->
            FilterChip(
                selected = category.hiddenMediaMode == offered_mode,
                onClick = { hidden_media_changes.set_hidden_media_mode(category.categoryId, offered_mode) },
                label = { Text(text = stringResource(hidden_mode_label(offered_mode))) },
            )
        }
    }
    row_buttons {
        if (category.hiddenMediaIds.isNotEmpty()) {
            row_button(R.string.unhide_all_in_category) { on_mode(CategoryRowMode.CONFIRMING_UNHIDE) }
        }
        if (can_undo_unhide) {
            row_button(R.string.undo_action, on_press = hidden_media_changes::undo_unhide_all_in_category)
        }
    }
}

/** The action is named again beside Cancel, so that it is clear what is being confirmed. */
@Composable
private fun confirmation_buttons(
    @StringRes action_label: Int,
    on_finish: () -> Unit,
    on_confirm: () -> Unit,
) {
    row_buttons {
        Text(text = stringResource(action_label), style = MaterialTheme.typography.labelLarge)
        row_button(R.string.confirm_action) {
            on_confirm()
            on_finish()
        }
        row_button(R.string.cancel_action, on_press = on_finish)
    }
}

@Composable
private fun row_buttons(content: @Composable () -> Unit) {
    Row(
        modifier = Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = screen_spacing),
        horizontalArrangement = Arrangement.spacedBy(screen_spacing),
    ) {
        content()
    }
}

@Composable
private fun row_button(@StringRes label: Int, on_press: () -> Unit) {
    TextButton(onClick = on_press) { Text(text = stringResource(label)) }
}

private fun hidden_mode_label(mode: CategoryHiddenMode): Int = when (mode) {
    CategoryHiddenMode.HIDE_HIDDEN -> R.string.hidden_filter_hide_hidden
    CategoryHiddenMode.SHOW_ONLY_HIDDEN -> R.string.hidden_filter_show_only_hidden
    CategoryHiddenMode.SHOW_ALL -> R.string.hidden_filter_show_all
}
