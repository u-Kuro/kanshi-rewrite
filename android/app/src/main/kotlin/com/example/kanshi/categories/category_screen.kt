package com.example.kanshi.categories

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.R
import com.example.kanshi.kernel.screen_header
import com.example.kanshi.media_list.MediaListViewModel

/** Every category in stored order; pressing a name opens what can be done with that one. */
@Composable
fun category_screen(view_model: MediaListViewModel, on_close: () -> Unit) {
    val ui_state by view_model.media_list.state.collectAsStateWithLifecycle()
    val undo by view_model.hidden_media_changes.undo.collectAsStateWithLifecycle()
    var open_category_id by rememberSaveable { mutableStateOf<String?>(null) }
    Column(modifier = Modifier.fillMaxSize()) {
        screen_header(R.string.categories, on_close)
        LazyColumn(modifier = Modifier.fillMaxWidth()) {
            items(ui_state.loaded?.categories.orEmpty(), key = { it.categoryId }) { category ->
                category_row(
                    category = category,
                    is_open = category.categoryId == open_category_id,
                    can_undo_unhide = undo.of_category.any { it.categoryId == category.categoryId },
                    view_model = view_model,
                    on_toggle = {
                        open_category_id = category.categoryId.takeIf { it != open_category_id }
                    },
                )
            }
            item {
                category_name_form(
                    initial_name = "",
                    save_label = R.string.create_category,
                    on_save = view_model.category_changes::add_category,
                )
            }
        }
    }
}
