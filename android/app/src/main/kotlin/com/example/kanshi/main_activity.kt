package com.example.kanshi

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.kanshi.backup.DocumentBackupPlace
import com.example.kanshi.core.ColorSchemeChoice
import com.example.kanshi.kernel.app_theme
import com.example.kanshi.media_list.MediaListViewModel

class MainActivity : ComponentActivity() {
    /** What the sign-in redirect carried, until the screens have taken it. */
    private var redirect_fragment by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        take_redirect(intent)
        val kanshi_application = application as KanshiApplication
        setContent {
            var color_scheme by remember { mutableStateOf(ColorSchemeChoice.SYSTEM) }
            app_theme(color_scheme) {
                core_gate(kanshi_application, Modifier.safeDrawingPadding()) { core ->
                    val default_category_name = stringResource(R.string.default_category_name)
                    val view_model: MediaListViewModel = viewModel(
                        factory = viewModelFactory {
                            initializer {
                                val loader = kanshi_application.initial_data_loader
                                val backup_place = DocumentBackupPlace(kanshi_application, core)
                                val sign_in = kanshi_application.account_sign_in
                                val saving = kanshi_application.list_saving
                                MediaListViewModel(core, default_category_name, loader, backup_place, sign_in, saving)
                            }
                        },
                    )
                    val settings_state by view_model.settings.state.collectAsStateWithLifecycle()
                    settings_state.settings?.let { stored -> SideEffect { color_scheme = stored.colorScheme } }
                    redirect_fragment?.let { fragment ->
                        LaunchedEffect(fragment) {
                            view_model.account.complete_sign_in(fragment)
                            redirect_fragment = null
                        }
                    }
                    kanshi_screens(view_model)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        take_redirect(intent)
    }

    /** Only the sign-in redirect opens this activity with an address. It is taken once. */
    private fun take_redirect(opening_intent: Intent) {
        val fragment = opening_intent.data?.encodedFragment ?: return
        redirect_fragment = fragment
        opening_intent.data = null
    }
}
