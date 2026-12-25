package com.example.kanshi.list_editing

import com.example.kanshi.R
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.ListDraftCheck
import com.example.kanshi.core.ListDraftItem
import com.example.kanshi.core.ListSaveOutcome
import com.example.kanshi.core.ListSavingInterface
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
    val is_saving: Boolean = false,
)

/** The state of the drawer that edits one entry's place on the list. */
class ListEntryDrawerStateHolder(
    private val core: KanshiCoreInterface,
    private val runner: CoreRunner,
    private val list_saving: ListSavingInterface,
    private val reload_lists: () -> Unit,
    private val require_sign_in: () -> Unit,
) {
    private var open_job: Job? = null
    private var check_job: Job? = null
    private var edit_check_wait_job: Job? = null
    private val mutable_save_notice = MutableStateFlow<Int?>(null)

    /** What the last save has to say. It outlives the drawer, which may be closed before the answer. */
    val save_notice: StateFlow<Int?> = mutable_save_notice.asStateFlow()
    private val mutable_state = MutableStateFlow<OpenedListEntryDrawer?>(null)
    val state: StateFlow<OpenedListEntryDrawer?> = mutable_state.asStateFlow()

    fun open(media_id: UInt, media_kind: MediaKind?) {
        close()
        dismiss_save_notice()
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
        dismiss_save_notice()
        mutable_state.value = opened.copy(edited_draft = edited_draft)
        check_job?.cancel()
        check_job = runner.launch({ core.checkListDraft(opened.media_id, edited_draft) }) { check ->
            mutable_state.update { current -> current?.copy(check = check) }
        }
    }

    fun save() {
        val opened = mutable_state.value ?: return
        if (opened.is_saving) return
        dismiss_save_notice()
        mutable_state.value = opened.copy(is_saving = true)
        runner.launch_request({ list_saving.saveListDraft(opened.media_id, opened.edited_draft) }, ::take_outcome)
            .invokeOnCompletion { mutable_state.update { current -> current?.copy(is_saving = false) } }
    }

    fun dismiss_save_notice() {
        mutable_save_notice.value = null
    }

    private fun take_outcome(outcome: ListSaveOutcome) {
        when (outcome) {
            is ListSaveOutcome.Saved -> {
                close()
                reload_lists()
                check_saved_edits_after(outcome.checkAfterMilliseconds)
            }
            is ListSaveOutcome.NothingToSave -> close()
            is ListSaveOutcome.SignInRequired -> {
                require_sign_in()
                mutable_save_notice.value = R.string.save_needs_sign_in
            }
            is ListSaveOutcome.Rejected -> mutable_save_notice.value = R.string.save_rejected
            is ListSaveOutcome.NotSaved -> mutable_save_notice.value = R.string.save_not_saved
        }
    }

    /** Edits saved close together are compared with AniList once, after the last of them. */
    private fun check_saved_edits_after(wait_milliseconds: ULong) {
        edit_check_wait_job?.cancel()
        edit_check_wait_job = runner.launch_after(wait_milliseconds.toLong()) {
            runner.launch_request(list_saving::checkSavedEdits) { mismatches ->
                if (mismatches.isNotEmpty()) {
                    mutable_save_notice.value = R.string.save_not_kept
                    reload_lists()
                }
            }
        }
    }
}
