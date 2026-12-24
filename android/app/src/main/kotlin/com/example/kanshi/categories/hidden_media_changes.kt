package com.example.kanshi.categories

import com.example.kanshi.core.CategoryHiddenEntry
import com.example.kanshi.core.CategoryHiddenMode
import com.example.kanshi.core.KanshiCoreInterface
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** What the last unhide actions cleared, kept until it is put back. Empty when there is nothing to undo. */
data class UnhideUndo(
    /** Of one category, named by its entries; a screen offers this Undo on that category only. */
    val of_category: List<CategoryHiddenEntry> = emptyList(),
    val of_everything: List<CategoryHiddenEntry> = emptyList(),
)

private fun List<CategoryHiddenEntry>.has_hidden_media(): Boolean = any { it.hiddenMediaIds.isNotEmpty() }

/** Hides and shows entries of categories. `run_change` runs one change of the store. */
class HiddenMediaChanges(
    private val core: KanshiCoreInterface,
    private val run_change: (change: () -> Unit) -> Unit,
) {
    private val mutable_undo = MutableStateFlow(UnhideUndo())
    val undo: StateFlow<UnhideUndo> = mutable_undo.asStateFlow()

    fun set_hidden_media_mode(category_id: String, chosen_mode: CategoryHiddenMode) {
        run_change { core.setCategoryHiddenMediaMode(category_id, chosen_mode) }
    }

    fun hide_media(category_id: String, media_id: UInt) {
        run_change { core.hideMediaInCategory(category_id, media_id) }
    }

    fun show_media(category_id: String, media_id: UInt) {
        run_change { core.showMediaInCategory(category_id, media_id) }
    }

    fun unhide_all_in_category(category_id: String) {
        unhide({ core.unhideAllInCategory(category_id) }) { copy(of_category = it) }
    }

    fun unhide_everything() {
        unhide(core::unhideEverything) { copy(of_everything = it) }
    }

    fun undo_unhide_all_in_category() {
        put_back(mutable_undo.value.of_category) { copy(of_category = emptyList()) }
    }

    fun undo_unhide_everything() {
        put_back(mutable_undo.value.of_everything) { copy(of_everything = emptyList()) }
    }

    /** An action that cleared nothing keeps the earlier Undo. */
    private fun unhide(
        clear: () -> List<CategoryHiddenEntry>,
        keep: UnhideUndo.(List<CategoryHiddenEntry>) -> UnhideUndo,
    ) {
        run_change {
            val cleared = clear()
            if (cleared.has_hidden_media()) {
                mutable_undo.update { it.keep(cleared) }
            }
        }
    }

    /** The Undo stays offered when putting the entries back fails. */
    private fun put_back(entries: List<CategoryHiddenEntry>, forget: UnhideUndo.() -> UnhideUndo) {
        if (entries.isEmpty()) {
            return
        }
        run_change {
            core.restoreHiddenSnapshot(entries)
            mutable_undo.update { it.forget() }
        }
    }
}
