package com.example.kanshi.affinities

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.R
import com.example.kanshi.kernel.CoreRunner
import com.example.kanshi.kernel.first_read_indicator
import com.example.kanshi.kernel.screen_header
import com.example.kanshi.kernel.spaced_lazy_column

/** The ranked affinities of the last recommendation run, one feature group at a time. */
@Composable
fun affinities_screen(holder: AffinitiesStateHolder, runner: CoreRunner, on_close: () -> Unit) {
    val ui_state by holder.state.collectAsStateWithLifecycle()
    LaunchedEffect(holder) { holder.load() }
    Column(modifier = Modifier.fillMaxSize()) {
        screen_header(R.string.affinities_view, on_close)
        val groups = ui_state.groups
        if (groups == null) {
            first_read_indicator(runner)
        } else {
            spaced_lazy_column { affinity_items(groups, ui_state.choice, holder::choose) }
        }
    }
}
