package com.example.kanshi

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.kanshi.media_list.MediaListViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val kanshi_application = application as KanshiApplication
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    core_gate(kanshi_application, Modifier.safeDrawingPadding()) { core ->
                        val default_category_name = stringResource(R.string.default_category_name)
                        val view_model: MediaListViewModel = viewModel(
                            factory = viewModelFactory {
                                initializer {
                                    val loader = kanshi_application.initial_data_loader
                                    MediaListViewModel(core, default_category_name, loader)
                                }
                            },
                        )
                        kanshi_screens(view_model)
                    }
                }
            }
        }
    }
}
