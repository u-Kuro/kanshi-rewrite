package com.example.kanshi.media_list

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.kanshi.account.AccountStateHolder
import com.example.kanshi.affinities.AffinitiesStateHolder
import com.example.kanshi.backup.BackupPlace
import com.example.kanshi.catalog.CatalogLoadStateHolder
import com.example.kanshi.catalog.InitialDataLoader
import com.example.kanshi.categories.CategoryChanges
import com.example.kanshi.categories.HiddenMediaChanges
import com.example.kanshi.core.AccountSignInInterface
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.ListSavingInterface
import com.example.kanshi.kernel.CoreRunner
import com.example.kanshi.list_editing.ListEntryDrawerStateHolder
import com.example.kanshi.recommendations.RecommendationUpdate
import com.example.kanshi.settings.SettingsStateHolder
import kotlinx.coroutines.Dispatchers

private const val ONE_CALL_AT_A_TIME = 1

/** The one ViewModel of every screen. The app owns `core` and keeps it open. */
class MediaListViewModel(
    core: KanshiCoreInterface,
    default_category_name: String,
    initial_data_loader: InitialDataLoader,
    backup_place: BackupPlace,
    account_sign_in: AccountSignInInterface,
    list_saving: ListSavingInterface,
) : ViewModel() {
    val runner = CoreRunner(viewModelScope, Dispatchers.IO.limitedParallelism(ONE_CALL_AT_A_TIME))
    val media_list = MediaListStateHolder(core, runner, default_category_name)
    private val run_change: (() -> Unit) -> Unit = { change -> runner.launch(change) { media_list.reload() } }
    val media_details = MediaDetailsStateHolder(core, runner, media_list::reload)
    val affinities = AffinitiesStateHolder(core, runner)
    val account = AccountStateHolder(core, account_sign_in, runner) {
        recommendation_update.update(is_new_catalog = false)
    }
    private val recommendation_update: RecommendationUpdate =
        RecommendationUpdate(core, list_saving, runner, account::require_sign_in, media_list::reload)
    val list_entry_drawer =
        ListEntryDrawerStateHolder(core, runner, list_saving, media_list::reload, account::require_sign_in)
    val settings = SettingsStateHolder(core, runner, backup_place, media_list::reload)
    val category_changes = CategoryChanges(core, run_change)
    val hidden_media_changes = HiddenMediaChanges(core, run_change)
    private val download_runner = CoreRunner(viewModelScope, Dispatchers.IO.limitedParallelism(ONE_CALL_AT_A_TIME))
    val catalog_load = CatalogLoadStateHolder(initial_data_loader, download_runner) { is_new_catalog ->
        if (is_new_catalog) media_list.reload()
        recommendation_update.update(is_new_catalog)
    }

    init {
        media_list.reload()
        settings.load()
        account.load()
        catalog_load.load()
    }
}
