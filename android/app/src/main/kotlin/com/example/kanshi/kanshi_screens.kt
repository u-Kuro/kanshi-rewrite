package com.example.kanshi

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.categories.category_screen
import com.example.kanshi.kernel.failure_banner
import com.example.kanshi.kernel.failure_message
import com.example.kanshi.media_list.MediaListViewModel
import com.example.kanshi.media_list.media_details_view
import com.example.kanshi.media_list.media_list_screen

private const val LISTS_SCREEN_KEY = "lists"
private const val CATEGORIES_SCREEN_KEY = "categories"

/** The screen in view, under the last failure. A screen keeps its scroll position while another covers it. */
@Composable
fun kanshi_screens(view_model: MediaListViewModel) {
    var is_category_screen_open by rememberSaveable { mutableStateOf(false) }
    val failure by view_model.runner.failure.collectAsStateWithLifecycle()
    val screen_states = rememberSaveableStateHolder()
    val opened_details by view_model.media_details.state.collectAsStateWithLifecycle()
    Column(modifier = Modifier.fillMaxSize()) {
        failure?.let { shown_failure ->
            failure_banner(failure_message(shown_failure), R.string.close_action, view_model.runner::dismiss_failure)
        }
        if (is_category_screen_open) {
            BackHandler { is_category_screen_open = false }
            screen_states.SaveableStateProvider(CATEGORIES_SCREEN_KEY) {
                category_screen(view_model) { is_category_screen_open = false }
            }
        } else {
            screen_states.SaveableStateProvider(LISTS_SCREEN_KEY) {
                Box {
                    media_list_screen(view_model) { is_category_screen_open = true }
                    opened_details?.let { media_details_view(it, view_model.media_details) }
                }
            }
        }
    }
}
