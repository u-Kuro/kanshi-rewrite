package com.example.kanshi.categories

import com.example.kanshi.core.KanshiCoreInterface
import java.util.UUID

/** Adds, copies, renames, deletes and reorders categories. `run_change` runs one change of the store. */
class CategoryChanges(
    private val core: KanshiCoreInterface,
    private val run_change: (change: () -> Unit) -> Unit,
    private val create_category_id: () -> String = { UUID.randomUUID().toString() },
) {
    fun add_category(typed_name: String) {
        with_usable_name(typed_name) { name -> core.addCategory(create_category_id(), name) }
    }

    /** The screen words the name of the copy, as the web does from the name of the source. */
    fun copy_category(source_category_id: String, typed_name: String) {
        with_usable_name(typed_name) { name -> core.copyCategory(source_category_id, create_category_id(), name) }
    }

    fun rename_category(category_id: String, typed_name: String) {
        with_usable_name(typed_name) { name -> core.renameCategory(category_id, name) }
    }

    fun delete_category(category_id: String) {
        run_change { core.deleteCategory(category_id) }
    }

    /** The order is read inside the change, so that two quick presses move two steps. */
    fun move_category(category_id: String, move: CategoryMove) {
        run_change {
            moved_category_ids(core.readCategoryList(), category_id, move)?.let(core::reorderCategories)
        }
    }

    private fun with_usable_name(typed_name: String, change: (name: String) -> Unit) {
        val name = usable_category_name(typed_name) ?: return
        run_change { change(name) }
    }
}
