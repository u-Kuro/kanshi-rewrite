package com.example.kanshi.media_list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.KanshiScreen
import com.example.kanshi.R
import com.example.kanshi.account.account_control
import com.example.kanshi.core.CategoryListItem
import com.example.kanshi.kernel.FILL_REMAINING_WEIGHT
import com.example.kanshi.kernel.first_read_indicator
import com.example.kanshi.kernel.labelled_text_field
import com.example.kanshi.kernel.screen_spacing

/** The lists screen: the categories, the title search and one page of cards. */
@Composable
fun media_list_screen(view_model: MediaListViewModel, on_open_screen: (KanshiScreen) -> Unit) {
    val ui_state by view_model.media_list.state.collectAsStateWithLifecycle()
    Column(modifier = Modifier.fillMaxSize()) {
        val loaded = ui_state.loaded
        if (loaded == null) {
            first_read_indicator(view_model.runner)
        } else {
            account_control(view_model.account)
            category_chips(
                loaded.categories,
                loaded.chosen_category.categoryId,
                view_model.media_list::choose_category,
            )
            home_actions(on_open_screen)
            title_search_field(ui_state.searched_text, view_model.media_list::search)
            media_card_grid(
                loaded.page.cards,
                loaded.chosen_category.categoryId,
                loaded.page_index,
                { media_id -> view_model.media_details.open(loaded.chosen_category.categoryId, media_id) },
                Modifier.weight(FILL_REMAINING_WEIGHT),
            )
            page_controls(loaded.page_index, loaded.page.pageCount, view_model.media_list::choose_page)
        }
    }
}

@Composable
private fun home_actions(on_open_screen: (KanshiScreen) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextButton(onClick = { on_open_screen(KanshiScreen.CATEGORIES) }) {
            Text(text = stringResource(R.string.categories))
        }
        TextButton(onClick = { on_open_screen(KanshiScreen.SETTINGS) }) {
            Text(text = stringResource(R.string.settings))
        }
        IconButton(onClick = { on_open_screen(KanshiScreen.AFFINITIES) }) {
            Icon(
                painter = painterResource(R.drawable.ic_affinities),
                contentDescription = stringResource(R.string.affinities_view),
            )
        }
    }
}

@Composable
private fun category_chips(
    categories: List<CategoryListItem>,
    chosen_category_id: String,
    on_choose: (String) -> Unit,
) {
    LazyRow(
        modifier = Modifier.padding(horizontal = screen_spacing),
        horizontalArrangement = Arrangement.spacedBy(screen_spacing),
    ) {
        items(categories, key = { it.categoryId }) { category ->
            FilterChip(
                selected = category.categoryId == chosen_category_id,
                onClick = { on_choose(category.categoryId) },
                label = { Text(text = category.name) },
            )
        }
    }
}

/** Keeps the typed text itself, so the cursor does not wait for the state holder's flow. */
@Composable
private fun title_search_field(initial_text: String, on_search: (String) -> Unit) {
    var typed_text by remember { mutableStateOf(initial_text) }
    labelled_text_field(
        label = R.string.search_titles,
        typed_text = typed_text,
        on_type = {
            typed_text = it
            on_search(it)
        },
        modifier = Modifier.fillMaxWidth().padding(horizontal = screen_spacing),
    )
}

@Composable
private fun page_controls(page_index: UInt, page_count: UInt, on_choose: (UInt) -> Unit) {
    if (page_count <= 1u) return
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceEvenly,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextButton(enabled = page_index > FIRST_PAGE_INDEX, onClick = { on_choose(page_index - 1u) }) {
            Text(text = stringResource(R.string.previous_page))
        }
        Text(text = "${page_index + 1u} / $page_count")
        TextButton(enabled = page_index + 1u < page_count, onClick = { on_choose(page_index + 1u) }) {
            Text(text = stringResource(R.string.next_page))
        }
    }
}
