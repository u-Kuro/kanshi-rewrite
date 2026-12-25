package com.example.kanshi.media_list

import com.example.kanshi.core.AffinityGroupBars
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.MediaDetailsItem
import com.example.kanshi.kernel.CoreRunner
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class OpenedMediaDetails(
    val category_id: String,
    val details: MediaDetailsItem,
    /** Null while the item affinities are closed. */
    val affinity_groups: List<AffinityGroupBars>? = null,
)

/** The state of the details view. `on_store_changed` runs after a change made from it. */
class MediaDetailsStateHolder(
    private val core: KanshiCoreInterface,
    private val runner: CoreRunner,
    private val on_store_changed: () -> Unit,
) {
    private var open_job: Job? = null
    private val mutable_state = MutableStateFlow<OpenedMediaDetails?>(null)
    val state: StateFlow<OpenedMediaDetails?> = mutable_state.asStateFlow()

    fun open(category_id: String, media_id: UInt) {
        open_job?.cancel()
        open_job = runner.launch({ core.readMediaDetails(category_id, media_id) }) { details ->
            mutable_state.value = details?.let { OpenedMediaDetails(category_id, it) }
        }
    }

    fun close() {
        open_job?.cancel()
        mutable_state.value = null
    }

    fun toggle_hidden() {
        val opened = mutable_state.value ?: return
        val media_id = opened.details.card.mediaId
        runner.launch({
            if (opened.details.card.isHiddenInCategory) {
                core.showMediaInCategory(opened.category_id, media_id)
            } else {
                core.hideMediaInCategory(opened.category_id, media_id)
            }
            core.readMediaDetails(opened.category_id, media_id)
        }) { details ->
            if (details != null) update_opened(media_id) { it.copy(details = details) }
            on_store_changed()
        }
    }

    fun toggle_affinities() {
        val opened = mutable_state.value ?: return
        val media_id = opened.details.card.mediaId
        if (opened.affinity_groups != null) {
            update_opened(media_id) { it.copy(affinity_groups = null) }
            return
        }
        runner.launch({ core.readTitleAffinityGroups(media_id) }) { groups ->
            update_opened(media_id) { it.copy(affinity_groups = groups) }
        }
    }

    /** A result that arrives after the view closed or moved to another entry changes nothing. */
    private fun update_opened(media_id: UInt, change: (OpenedMediaDetails) -> OpenedMediaDetails) {
        mutable_state.update { current ->
            if (current?.details?.card?.mediaId == media_id) change(current) else current
        }
    }
}
