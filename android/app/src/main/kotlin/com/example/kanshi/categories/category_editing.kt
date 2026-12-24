package com.example.kanshi.categories

import com.example.kanshi.core.CategoryListItem
import java.util.Collections

/** The same id as on the web, so that the first category is stored once however often a screen loads. */
const val DEFAULT_CATEGORY_ID = "default_category"

enum class CategoryMove(val position_offset: Int) {
    EARLIER(-1),
    LATER(1),
}

/** The id order after one step of one category, or null when the list has no room for that step. */
fun moved_category_ids(categories: List<CategoryListItem>, category_id: String, move: CategoryMove): List<String>? {
    val ordered_ids = categories.map { it.categoryId }.toMutableList()
    val from_index = ordered_ids.indexOf(category_id)
    val to_index = from_index + move.position_offset
    if (from_index !in ordered_ids.indices || to_index !in ordered_ids.indices) {
        return null
    }
    Collections.swap(ordered_ids, from_index, to_index)
    return ordered_ids
}

/** A name without its outer spaces, or null when nothing is left, so a blank name never reaches the store. */
fun usable_category_name(typed_name: String): String? = typed_name.trim().ifEmpty { null }
