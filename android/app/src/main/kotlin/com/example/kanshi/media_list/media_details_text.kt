package com.example.kanshi.media_list

import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

private const val PERCENT_PER_SCORE_POINT = 10.0
private const val NUMBERS_PER_COMPACT_STEP = 1000.0
private val compact_suffixes = listOf("", "K", "M", "B")
private const val MINUTES_PER_HOUR = 60u
private const val HOURS_SUFFIX = "h"
private const val MINUTES_SUFFIX = "m"
private const val DURATION_PART_SEPARATOR = " "
private const val TAG_RANK_SEPARATOR = " | "
private const val TAG_RANK_SUFFIX = "%"

private fun one_decimal_text(number: Double): String {
    val format = DecimalFormat("#.#", DecimalFormatSymbols(Locale.US))
    format.roundingMode = RoundingMode.HALF_UP
    return format.format(number)
}

/** The score out of 10, or null when the entry has none. */
fun score_out_of_ten_text(weighted_score: UByte?): String? = weighted_score
    ?.takeIf { it > 0u.toUByte() }
    ?.let { one_decimal_text(it.toInt() / PERCENT_PER_SCORE_POINT) }

/** Shortened from a thousand up (12.3K). */
fun popularity_text(popularity: UInt): String {
    var shortened = popularity.toDouble()
    var step = 0
    // Rounding can reach the next step: 999,950 reads as 1M, not 1000K.
    while (step < compact_suffixes.lastIndex && one_decimal_text(shortened).toDouble() >= NUMBERS_PER_COMPACT_STEP) {
        shortened /= NUMBERS_PER_COMPACT_STEP
        step += 1
    }
    return one_decimal_text(shortened) + compact_suffixes[step]
}

/** Hours and minutes, without whichever of them is zero (24m, 1h 30m, 1h). */
fun run_time_text(total_minutes: UInt): String {
    val hours = total_minutes / MINUTES_PER_HOUR
    val minutes = total_minutes % MINUTES_PER_HOUR
    return listOfNotNull(
        "$hours$HOURS_SUFFIX".takeIf { hours > 0u },
        "$minutes$MINUTES_SUFFIX".takeIf { minutes > 0u },
    ).joinToString(DURATION_PART_SEPARATOR)
}

fun tag_text(name: String, rank: UByte): String =
    if (rank > 0u.toUByte()) "$name$TAG_RANK_SEPARATOR$rank$TAG_RANK_SUFFIX" else name
