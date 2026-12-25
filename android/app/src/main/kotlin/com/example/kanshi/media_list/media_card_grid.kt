package com.example.kanshi.media_list

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.kanshi.R
import com.example.kanshi.core.MediaCardItem
import com.example.kanshi.core.MediaKind
import com.example.kanshi.kernel.screen_spacing

private val smallest_card_width = 112.dp

/** Width over height of an AniList cover. */
internal const val COVER_ASPECT_RATIO = 2f / 3f

private const val TITLE_LINE_COUNT = 2

/** The cards of one page. Another category or page starts at the top. */
@Composable
fun media_card_grid(
    cards: List<MediaCardItem>,
    category_id: String,
    page_index: UInt,
    on_open: (UInt) -> Unit,
    modifier: Modifier = Modifier,
) {
    val grid_state = rememberSaveable(category_id, page_index.toInt(), saver = LazyGridState.Saver) {
        LazyGridState()
    }
    LazyVerticalGrid(
        columns = GridCells.Adaptive(minSize = smallest_card_width),
        state = grid_state,
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(screen_spacing),
        horizontalArrangement = Arrangement.spacedBy(screen_spacing),
        verticalArrangement = Arrangement.spacedBy(screen_spacing),
    ) {
        // An item key must fit in a Bundle, which an unsigned number does not.
        items(cards, key = { it.mediaId.toInt() }) { card -> media_card(card) { on_open(card.mediaId) } }
    }
}

/** Cover, title, type, score and, when the entry is hidden in the chosen category, a marker. */
@Composable
private fun media_card(card: MediaCardItem, on_open: () -> Unit) {
    Column(modifier = Modifier.clickable(onClick = on_open)) {
        AsyncImage(
            model = card.coverImageUrl,
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxWidth().aspectRatio(COVER_ASPECT_RATIO),
        )
        Text(
            text = card.shownTitle ?: stringResource(R.string.media_fact_missing),
            maxLines = TITLE_LINE_COUNT,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.bodyMedium,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
            card.mediaKind?.let { kind ->
                Text(text = stringResource(media_kind_label(kind)), style = MaterialTheme.typography.labelSmall)
            }
            card.weightedScore?.let { score ->
                Text(text = score.toString(), style = MaterialTheme.typography.labelSmall)
            }
        }
        if (card.isHiddenInCategory) {
            Text(
                text = stringResource(R.string.media_hidden_marker),
                color = MaterialTheme.colorScheme.outline,
                style = MaterialTheme.typography.labelSmall,
            )
        }
    }
}

internal fun media_kind_label(kind: MediaKind): Int = when (kind) {
    MediaKind.ANIME -> R.string.media_type_anime
    MediaKind.MANGA -> R.string.media_type_manga
}
