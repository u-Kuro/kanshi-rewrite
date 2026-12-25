package com.example.kanshi.list_editing

import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.ListDraftCheck
import com.example.kanshi.core.ListDraftItem
import com.example.kanshi.core.MediaKind
import com.example.kanshi.kernel.CoreRunner
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

private val untouched_draft = ListDraftItem(listStatus = null, scoreText = "", progressText = "", volumesText = "")

private val unchecked_draft = ListDraftCheck(canSave = false, isInvalid = false)

data class OpenedListEntryDrawer(
    val media_id: UInt,
    val media_kind: MediaKind?,
    val stored_draft: ListDraftItem,
    /**
     * Only what the user changed. The core leaves an empty field as it is,
     * so an untouched one never sends an older value back.
     */
    val edited_draft: ListDraftItem = untouched_draft,
    val check: ListDraftCheck = unchecked_draft,
)

/** The state of the drawer that edits one entry's place on the list. */
class ListEntryDrawerStateHolder(
    private val core: KanshiCoreInterface,
    private val runner: CoreRunner,
) {
    private var open_job: Job? = null
    private var check_job: Job? = null
    private val mutable_state = MutableStateFlow<OpenedListEntryDrawer?>(null)
    val state: StateFlow<OpenedListEntryDrawer?> = mutable_state.asStateFlow()

    fun open(media_id: UInt, media_kind: MediaKind?) {
        close()
        open_job = runner.launch({ core.readListDraft(media_id) }) { stored_draft ->
            mutable_state.value = OpenedListEntryDrawer(media_id, media_kind, stored_draft)
        }
    }

    fun close() {
        open_job?.cancel()
        check_job?.cancel()
        mutable_state.value = null
    }

    /** Only the check of the newest draft is kept. */
    fun edit(change: (ListDraftItem) -> ListDraftItem) {
        val opened = mutable_state.value ?: return
        val edited_draft = change(opened.edited_draft)
        mutable_state.value = opened.copy(edited_draft = edited_draft)
        check_job?.cancel()
        check_job = runner.launch({ core.checkListDraft(opened.media_id, edited_draft) }) { check ->
            mutable_state.update { current -> current?.copy(check = check) }
        }
    }
}
