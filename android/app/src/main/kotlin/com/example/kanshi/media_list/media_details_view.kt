package com.example.kanshi.media_list

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.fromHtml
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.kanshi.R
import com.example.kanshi.affinities.AffinityChoice
import com.example.kanshi.affinities.affinity_items
import com.example.kanshi.core.MediaDetailsItem
import com.example.kanshi.core.MediaFormatKind
import com.example.kanshi.core.MediaKind
import com.example.kanshi.core.ReleaseStatusKind
import com.example.kanshi.core.SeasonKind
import com.example.kanshi.kernel.screen_spacing

private val details_cover_width = 200.dp

/** The details of one entry over the screen it was opened from: facts, actions and, on request, its affinities. */
@Composable
fun media_details_view(opened: OpenedMediaDetails, holder: MediaDetailsStateHolder) {
    BackHandler { holder.close() }
    val details = opened.details
    val media_id = details.card.mediaId.toInt()
    val list_state = rememberSaveable(media_id, saver = LazyListState.Saver) { LazyListState() }
    var affinity_choice by remember(media_id) { mutableStateOf(AffinityChoice()) }
    Surface(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            state = list_state,
            contentPadding = PaddingValues(screen_spacing),
            verticalArrangement = Arrangement.spacedBy(screen_spacing),
        ) {
            item { TextButton(onClick = holder::close) { Text(text = stringResource(R.string.close_action)) } }
            item { details_picture(details) }
            item { details_facts(details) }
            item { details_chips(details.studioNames) }
            item { details_chips(details.genreNames) }
            item { details_chips(details.tags.map { tag_text(it.name, it.rank) }) }
            details.description?.let { description ->
                item { Text(text = AnnotatedString.fromHtml(description)) }
            }
            item { details_actions(details, opened.affinity_groups != null, holder) }
            opened.affinity_groups?.let { groups ->
                affinity_items(groups, affinity_choice) { affinity_choice = it }
            }
        }
    }
}

/** The banner of the entry, else its cover. */
@Composable
private fun details_picture(details: MediaDetailsItem) {
    val banner_url = details.bannerUrl
    AsyncImage(
        model = banner_url ?: details.card.coverImageUrl,
        contentDescription = null,
        contentScale = ContentScale.FillWidth,
        modifier = if (banner_url != null) {
            Modifier.fillMaxWidth()
        } else {
            Modifier.width(details_cover_width).aspectRatio(COVER_ASPECT_RATIO)
        },
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun details_facts(details: MediaDetailsItem) {
    val missing_fact = stringResource(R.string.media_fact_missing)
    val format_text = details.format?.let { stringResource(format_label(it)) } ?: missing_fact
    val season_text = listOfNotNull(
        details.season?.let { stringResource(season_label(it)) },
        details.shownYear?.toString(),
    ).joinToString(" ").ifEmpty { missing_fact }
    val score_mark = stringResource(R.string.media_score_mark)
    val score_missing = stringResource(R.string.media_score_missing)
    Column(verticalArrangement = Arrangement.spacedBy(screen_spacing)) {
        Text(text = details.card.shownTitle ?: missing_fact, style = MaterialTheme.typography.headlineSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
            details.card.mediaKind?.let { Text(text = stringResource(media_kind_label(it))) }
            Text(text = "$score_mark ${score_out_of_ten_text(details.card.weightedScore) ?: score_missing}")
            Text(text = popularity_text(details.popularity))
            Text(text = details.countryOfOrigin?.let { "$format_text ($it)" } ?: format_text)
            Text(text = season_text)
            Text(text = details.releaseStatus?.let { stringResource(release_status_label(it)) } ?: missing_fact)
            details_length(details)
        }
    }
}

/** The volume count of a manga or the run time of anything else; nothing when the entry has none. */
@Composable
private fun details_length(details: MediaDetailsItem) {
    if (details.card.mediaKind == MediaKind.MANGA) {
        val volumes = details.volumes?.takeIf { it > 0u } ?: return
        val unit = if (volumes == 1u) R.string.media_volume_one else R.string.media_volume_many
        Text(text = "$volumes ${stringResource(unit)}")
    } else {
        val minutes = details.durationMinutes?.takeIf { it > 0u } ?: return
        Text(text = run_time_text(minutes))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun details_chips(texts: List<String>) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(screen_spacing),
        verticalArrangement = Arrangement.spacedBy(screen_spacing),
    ) {
        texts.forEach { text ->
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.small) {
                Text(
                    text = text,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(screen_spacing),
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun details_actions(
    details: MediaDetailsItem,
    is_showing_affinities: Boolean,
    holder: MediaDetailsStateHolder,
) {
    val uri_handler = LocalUriHandler.current
    FlowRow(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
        TextButton(onClick = holder::toggle_hidden) {
            val label = if (details.card.isHiddenInCategory) R.string.show_entry else R.string.hide_entry
            Text(text = stringResource(label))
        }
        details.youtubeUrl?.let { url ->
            TextButton(onClick = { uri_handler.openUri(url) }) { Text(text = stringResource(R.string.youtube_action)) }
        }
        details.anilistPageUrl?.let { url ->
            TextButton(onClick = { uri_handler.openUri(url) }) { Text(text = stringResource(R.string.anilist_action)) }
        }
        FilterChip(
            selected = is_showing_affinities,
            onClick = holder::toggle_affinities,
            label = { Text(text = stringResource(R.string.item_affinities)) },
        )
    }
}

private fun format_label(format: MediaFormatKind): Int = when (format) {
    MediaFormatKind.TV -> R.string.media_format_tv
    MediaFormatKind.TV_SHORT -> R.string.media_format_tv_short
    MediaFormatKind.MOVIE -> R.string.media_format_movie
    MediaFormatKind.SPECIAL -> R.string.media_format_special
    MediaFormatKind.OVA -> R.string.media_format_ova
    MediaFormatKind.ONA -> R.string.media_format_ona
    MediaFormatKind.MUSIC -> R.string.media_format_music
    MediaFormatKind.MANGA -> R.string.media_type_manga
    MediaFormatKind.NOVEL -> R.string.media_format_novel
    MediaFormatKind.ONE_SHOT -> R.string.media_format_one_shot
}

private fun season_label(season: SeasonKind): Int = when (season) {
    SeasonKind.WINTER -> R.string.media_season_winter
    SeasonKind.SPRING -> R.string.media_season_spring
    SeasonKind.SUMMER -> R.string.media_season_summer
    SeasonKind.FALL -> R.string.media_season_fall
}

private fun release_status_label(status: ReleaseStatusKind): Int = when (status) {
    ReleaseStatusKind.FINISHED -> R.string.media_release_status_finished
    ReleaseStatusKind.RELEASING -> R.string.media_release_status_releasing
    ReleaseStatusKind.NOT_YET_RELEASED -> R.string.media_release_status_not_yet_released
    ReleaseStatusKind.CANCELLED -> R.string.media_release_status_cancelled
    ReleaseStatusKind.HIATUS -> R.string.media_release_status_hiatus
}
