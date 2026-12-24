package com.example.kanshi.media_list

import com.example.kanshi.categories.DEFAULT_CATEGORY_ID
import com.example.kanshi.core.CategoryListItem
import com.example.kanshi.core.CategoryPage
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.LocalMoment
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.concurrent.TimeUnit

const val FIRST_PAGE_INDEX = 0u

/** Calendar counts months from 0, the core from 1. */
private const val MONTH_NUMBER_OFFSET = 1

/** What the person has chosen on the lists screen. Nothing here is stored. */
data class MediaListChoices(
    val chosen_category_id: String? = null,
    val searched_text: String = "",
    val page_index: UInt = FIRST_PAGE_INDEX,
)

/** The categories and one page of the chosen one, as read together. */
data class LoadedMediaList(
    val categories: List<CategoryListItem>,
    val chosen_category: CategoryListItem,
    val page: CategoryPage,
    val page_index: UInt,
)

/** Gregorian whatever the phone's locale, because seasons are counted in Gregorian years. */
fun current_local_moment(): LocalMoment {
    val calendar = GregorianCalendar()
    return LocalMoment(
        year = calendar.get(Calendar.YEAR).toUShort(),
        month = (calendar.get(Calendar.MONTH) + MONTH_NUMBER_OFFSET).toUByte(),
        epochSeconds = TimeUnit.MILLISECONDS.toSeconds(calendar.timeInMillis),
    )
}

/** A blocking call. The first category is shown before any choice and after the chosen one is gone. */
fun load_media_list(
    core: KanshiCoreInterface,
    choices: MediaListChoices,
    default_category_name: String,
    local_moment: LocalMoment,
): LoadedMediaList {
    val categories = core.ensureCategoryList(DEFAULT_CATEGORY_ID, default_category_name)
    val chosen_category = categories.find { it.categoryId == choices.chosen_category_id } ?: categories.first()
    val read_page = { page_index: UInt ->
        core.readCategoryPage(chosen_category.categoryId, choices.searched_text, page_index, local_moment)
    }
    val requested_page = read_page(choices.page_index)
    // A list that got shorter than the requested page moves back to its last page.
    val last_page_index = requested_page.pageCount.coerceAtLeast(1u) - 1u
    val page_index = choices.page_index.coerceAtMost(last_page_index)
    val page = if (page_index == choices.page_index) requested_page else read_page(page_index)
    return LoadedMediaList(categories, chosen_category, page, page_index)
}
