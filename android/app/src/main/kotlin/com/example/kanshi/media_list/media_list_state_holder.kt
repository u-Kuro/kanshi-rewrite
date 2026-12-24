package com.example.kanshi.media_list

import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.LocalMoment
import com.example.kanshi.kernel.CoreRunner
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class MediaListUiState(
    /** As typed, ahead of the list that follows from it. */
    val searched_text: String = "",
    /** Null until the first read ends. */
    val loaded: LoadedMediaList? = null,
)

/** The state of the lists screen. Its functions are called on the thread of the runner's scope. */
class MediaListStateHolder(
    private val core: KanshiCoreInterface,
    private val runner: CoreRunner,
    private val default_category_name: String,
    private val read_local_moment: () -> LocalMoment = ::current_local_moment,
) {
    private var choices = MediaListChoices()
    private var reload_job: Job? = null
    private val mutable_state = MutableStateFlow(MediaListUiState())
    val state: StateFlow<MediaListUiState> = mutable_state.asStateFlow()

    /** Only the newest read is shown: an older one still running is cancelled. */
    fun reload() {
        val requested_choices = choices
        reload_job?.cancel()
        reload_job = runner.launch(
            { load_media_list(core, requested_choices, default_category_name, read_local_moment()) },
        ) { loaded ->
            choices = choices.copy(
                chosen_category_id = loaded.chosen_category.categoryId,
                page_index = loaded.page_index,
            )
            mutable_state.update { it.copy(loaded = loaded) }
        }
    }

    fun choose_category(category_id: String) {
        show(choices.copy(chosen_category_id = category_id, page_index = FIRST_PAGE_INDEX))
    }

    fun search(searched_text: String) {
        mutable_state.update { it.copy(searched_text = searched_text) }
        show(choices.copy(searched_text = searched_text, page_index = FIRST_PAGE_INDEX))
    }

    fun choose_page(page_index: UInt) {
        show(choices.copy(page_index = page_index))
    }

    private fun show(new_choices: MediaListChoices) {
        choices = new_choices
        reload()
    }
}
