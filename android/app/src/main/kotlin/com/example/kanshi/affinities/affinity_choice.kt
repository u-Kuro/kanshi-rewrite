package com.example.kanshi.affinities

import com.example.kanshi.R
import com.example.kanshi.core.AffinityGroupBars
import com.example.kanshi.core.AffinityTaste
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

/** What the person chose to see. */
data class AffinityChoice(
    /** Null shows the first ranked group. */
    val group_name: String? = null,
    val tastes: Set<AffinityTaste> = AffinityTaste.entries.toSet(),
)

data class RankedGroup(val bars: AffinityGroupBars, val label: Int)

/** The key order is the order of the group picker: the item groups, then the number groups. */
private val group_labels = linkedMapOf(
    "genres" to R.string.feature_genres,
    "tags" to R.string.feature_tags,
    "studios" to R.string.feature_studios,
    "media_types" to R.string.feature_media_type,
    "formats" to R.string.feature_format,
    "seasons" to R.string.feature_season,
    "countries" to R.string.feature_country,
    "release_statuses" to R.string.feature_release_status,
    "sources" to R.string.feature_origin,
    "weighted_score" to R.string.feature_weighted_score,
    "popularity" to R.string.feature_popularity,
    "favourites_rate" to R.string.feature_favourites_rate,
    "episodes" to R.string.episodes_field,
    "chapters" to R.string.chapters_field,
    "volumes" to R.string.volumes_field,
    "duration" to R.string.feature_duration,
    "tags_count" to R.string.feature_tags_count,
    "genres_count" to R.string.feature_genres_count,
    "studios_main_count" to R.string.feature_studios_main_count,
    "studios_credited_count" to R.string.feature_studios_credited_count,
    "relations_count" to R.string.feature_relations_count,
    "season_year" to R.string.feature_season_year,
)

/** The groups the ranking holds, in picker order. */
fun ranked_groups(groups: List<AffinityGroupBars>): List<RankedGroup> = group_labels.mapNotNull { (name, label) ->
    groups.find { it.groupName == name }?.let { RankedGroup(it, label) }
}

/** A value above 0 carries its sign, so likes and dislikes read apart without the bar color. */
fun affinity_value_text(affinity_value: Double): String {
    val text = DecimalFormat("#.##", DecimalFormatSymbols(Locale.US)).format(affinity_value)
    return if (affinity_value > 0) "+$text" else text
}
