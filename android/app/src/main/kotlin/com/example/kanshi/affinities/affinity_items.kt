package com.example.kanshi.affinities

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.kanshi.R
import com.example.kanshi.core.AffinityBarItem
import com.example.kanshi.core.AffinityGroupBars
import com.example.kanshi.core.AffinityStanding
import com.example.kanshi.core.AffinityTaste
import com.example.kanshi.kernel.FILL_REMAINING_WEIGHT
import com.example.kanshi.kernel.screen_spacing

private val affinity_bar_height = 8.dp

/** The ranked affinities as list rows: pick one feature group, choose which tastes to see, one bar per item. */
@OptIn(ExperimentalLayoutApi::class)
fun LazyListScope.affinity_items(
    groups: List<AffinityGroupBars>,
    choice: AffinityChoice,
    on_choose: (AffinityChoice) -> Unit,
) {
    val offered = ranked_groups(groups)
    val shown = offered.find { it.bars.groupName == choice.group_name } ?: offered.firstOrNull()
    item {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
            offered.forEach { group ->
                FilterChip(
                    selected = group === shown,
                    onClick = { on_choose(choice.copy(group_name = group.bars.groupName)) },
                    label = { Text(text = stringResource(group.label)) },
                )
            }
        }
    }
    item { taste_chips(choice, on_choose) }
    val bars = shown?.bars?.bars.orEmpty().filter { is_bar_shown(it.standing, choice.tastes) }
    if (bars.isEmpty()) {
        item { Text(text = stringResource(R.string.affinities_empty)) }
    } else {
        items(bars, key = { it.itemName }) { bar -> affinity_bar_row(bar) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun taste_chips(choice: AffinityChoice, on_choose: (AffinityChoice) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
        AffinityTaste.entries.forEach { taste ->
            val toggled = if (taste in choice.tastes) choice.tastes - taste else choice.tastes + taste
            FilterChip(
                selected = taste in choice.tastes,
                onClick = { on_choose(choice.copy(tastes = toggled)) },
                label = { Text(text = stringResource(taste_label(taste))) },
            )
        }
        FilterChip(
            selected = shows_every_taste(choice.tastes),
            onClick = { on_choose(choice.copy(tastes = AffinityTaste.entries.toSet())) },
            label = { Text(text = stringResource(R.string.affinity_mix)) },
        )
    }
}

private fun shows_every_taste(tastes: Set<AffinityTaste>): Boolean = tastes.containsAll(AffinityTaste.entries)

/** A value the model is not fed has no taste, so it lists only while every taste is shown. */
private fun is_bar_shown(standing: AffinityStanding, tastes: Set<AffinityTaste>): Boolean = when (standing) {
    is AffinityStanding.Fed -> standing.taste in tastes
    is AffinityStanding.Unfed -> shows_every_taste(tastes)
}

@Composable
private fun affinity_bar_row(bar: AffinityBarItem) {
    when (val standing = bar.standing) {
        is AffinityStanding.Fed -> fed_bar_row(bar.itemName, standing)
        is AffinityStanding.Unfed -> bar_label_row(
            bar.itemName,
            standing.tagRank?.let { stringResource(R.string.affinity_tag_rank, it.toInt()) },
        )
    }
}

@Composable
private fun bar_label_row(item_name: String, value_text: String?) {
    Row(horizontalArrangement = Arrangement.spacedBy(screen_spacing)) {
        Text(text = item_name, modifier = Modifier.weight(FILL_REMAINING_WEIGHT))
        value_text?.let { Text(text = it) }
    }
}

@Composable
private fun fed_bar_row(item_name: String, standing: AffinityStanding.Fed) {
    val bar_color = when (standing.taste) {
        AffinityTaste.LIKES -> MaterialTheme.colorScheme.primary
        AffinityTaste.DISLIKES -> MaterialTheme.colorScheme.error
        AffinityTaste.OTHERS -> MaterialTheme.colorScheme.outline
    }
    Column(modifier = Modifier.fillMaxWidth()) {
        bar_label_row(item_name, affinity_value_text(standing.affinityValue))
        Box(
            modifier = Modifier
                .fillMaxWidth(standing.barShare.toFloat())
                .height(affinity_bar_height)
                .background(bar_color),
        )
    }
}

private fun taste_label(taste: AffinityTaste): Int = when (taste) {
    AffinityTaste.LIKES -> R.string.affinity_likes
    AffinityTaste.DISLIKES -> R.string.affinity_dislikes
    AffinityTaste.OTHERS -> R.string.affinity_others
}
