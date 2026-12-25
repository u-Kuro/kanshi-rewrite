package com.example.kanshi.affinities

import com.example.kanshi.core.AffinityGroupBars
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.kernel.CoreRunner
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class AffinitiesUiState(
    /** Null until the first read returns. */
    val groups: List<AffinityGroupBars>? = null,
    val choice: AffinityChoice = AffinityChoice(),
)

/** The state of the affinities screen. */
class AffinitiesStateHolder(
    private val core: KanshiCoreInterface,
    private val runner: CoreRunner,
) {
    private val mutable_state = MutableStateFlow(AffinitiesUiState())
    val state: StateFlow<AffinitiesUiState> = mutable_state.asStateFlow()

    /** Run each time the screen opens, since the recommendations may have been ranked anew. */
    fun load() {
        runner.launch(core::readAffinityGroups) { groups -> mutable_state.update { it.copy(groups = groups) } }
    }

    fun choose(choice: AffinityChoice) {
        mutable_state.update { it.copy(choice = choice) }
    }
}
