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
import com.example.kanshi.affinities.affinities_screen
import com.example.kanshi.categories.category_screen
import com.example.kanshi.kernel.failure_banner
import com.example.kanshi.kernel.failure_message
import com.example.kanshi.list_editing.list_entry_drawer
import com.example.kanshi.media_list.MediaListViewModel
import com.example.kanshi.media_list.media_details_view
import com.example.kanshi.media_list.media_list_screen
import com.example.kanshi.settings.settings_screen

/** The lists screen and the ones opened from it. */
enum class KanshiScreen { LISTS, CATEGORIES, AFFINITIES, SETTINGS }

/** The screen in view, under the last failure. A screen keeps its scroll position while another covers it. */
@Composable
fun kanshi_screens(view_model: MediaListViewModel) {
    var shown_screen by rememberSaveable { mutableStateOf(KanshiScreen.LISTS) }
    val failure by view_model.runner.failure.collectAsStateWithLifecycle()
    val save_notice by view_model.list_entry_drawer.save_notice.collectAsStateWithLifecycle()
    val screen_states = rememberSaveableStateHolder()
    val opened_details by view_model.media_details.state.collectAsStateWithLifecycle()
    val opened_drawer by view_model.list_entry_drawer.state.collectAsStateWithLifecycle()
    val show_lists = { shown_screen = KanshiScreen.LISTS }
    Column(modifier = Modifier.fillMaxSize()) {
        failure?.let { shown_failure ->
            failure_banner(failure_message(shown_failure), R.string.close_action, view_model.runner::dismiss_failure)
        }
        // An open drawer covers this banner and says the same itself.
        save_notice?.takeIf { opened_drawer == null }?.let { notice ->
            failure_banner(notice, R.string.close_action, view_model.list_entry_drawer::dismiss_save_notice)
        }
        if (shown_screen != KanshiScreen.LISTS) BackHandler(onBack = show_lists)
        screen_states.SaveableStateProvider(shown_screen) {
            when (shown_screen) {
                KanshiScreen.LISTS -> Box {
                    media_list_screen(view_model) { shown_screen = it }
                    opened_details?.let { opened ->
                        val card = opened.details.card
                        media_details_view(opened, view_model.media_details) {
                            view_model.list_entry_drawer.open(card.mediaId, card.mediaKind)
                        }
                    }
                    opened_drawer?.let { list_entry_drawer(it, view_model.list_entry_drawer) }
                }
                KanshiScreen.CATEGORIES -> category_screen(view_model, show_lists)
                KanshiScreen.AFFINITIES -> affinities_screen(view_model.affinities, view_model.runner, show_lists)
                KanshiScreen.SETTINGS -> settings_screen(view_model.settings, view_model.runner, show_lists)
            }
        }
    }
}
