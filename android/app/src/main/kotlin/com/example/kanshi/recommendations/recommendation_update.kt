package com.example.kanshi.recommendations

import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.ListRefreshOutcome
import com.example.kanshi.core.ListSavingInterface
import com.example.kanshi.core.RunListener
import com.example.kanshi.core.RunOutcome
import com.example.kanshi.kernel.CoreRunner

/** Reads the signed-in list again and ranks the stored catalog when either of them is new. */
class RecommendationUpdate(
    private val core: KanshiCoreInterface,
    private val list_saving: ListSavingInterface,
    private val runner: CoreRunner,
    private val require_sign_in: () -> Unit,
    private val reload: () -> Unit,
) {
    /** A newer ranking cancels the one still running. */
    @Volatile
    private var latest_ranking = 0

    fun update(is_new_catalog: Boolean) {
        runner.launch_request(list_saving::refreshStoredList) { outcome ->
            val refreshed = outcome as? ListRefreshOutcome.Refreshed
            if (refreshed?.isSignInRequired == true) require_sign_in()
            val is_list_changed = refreshed?.isListChanged == true
            if (is_list_changed) reload()
            if (is_list_changed || is_new_catalog) rank()
        }
    }

    private fun rank() {
        val ranking = ++latest_ranking
        val listener = object : RunListener {
            override fun isCancelled(): Boolean = ranking != latest_ranking

            override fun progressed(completedShare: Double) = Unit
        }
        runner.launch_request({ if (core.hasCatalog()) core.runRecommendations(listener) else null }) { outcome ->
            if (outcome is RunOutcome.Ranked) reload()
        }
    }
}
