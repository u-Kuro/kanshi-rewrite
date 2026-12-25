package com.example.kanshi.catalog

import com.example.kanshi.kernel.CoreRunner
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Loads the catalog when there is none. `runner` must not be the one the screens read with,
 * because a download would hold up every read behind it.
 */
class CatalogLoadStateHolder(
    private val loader: InitialDataLoader,
    private val runner: CoreRunner,
    private val on_ready: (is_new_catalog: Boolean) -> Unit,
) {
    private val mutable_state = MutableStateFlow<CatalogLoad?>(null)

    /** Null until the load ends. */
    val state: StateFlow<CatalogLoad?> = mutable_state.asStateFlow()

    fun load() {
        runner.launch(loader::load_if_missing) { result ->
            if (result !is CatalogLoad.Unavailable) on_ready(result is CatalogLoad.Loaded)
            mutable_state.value = result
        }
    }
}
