package com.example.kanshi

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.safeDrawingPadding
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
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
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
                                MediaListViewModel(core, default_category_name, loader, backup_place)
                            }
                        },
                    )
                    val settings_state by view_model.settings.state.collectAsStateWithLifecycle()
                    settings_state.settings?.let { stored -> SideEffect { color_scheme = stored.colorScheme } }
                    kanshi_screens(view_model)
                }
            }
        }
    }
}
