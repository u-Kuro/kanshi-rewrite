package com.example.kanshi.kernel

import android.graphics.Color
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.LocalActivity
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import com.example.kanshi.core.ColorSchemeChoice

/** The chosen color scheme over `content`, with system bar icons that stay readable on it. */
@Composable
fun app_theme(color_scheme: ColorSchemeChoice, content: @Composable () -> Unit) {
    val is_dark = when (color_scheme) {
        ColorSchemeChoice.SYSTEM -> isSystemInDarkTheme()
        ColorSchemeChoice.LIGHT -> false
        ColorSchemeChoice.DARK -> true
    }
    val activity = LocalActivity.current as? ComponentActivity
    LaunchedEffect(activity, is_dark) {
        val bar_style = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { is_dark }
        activity?.enableEdgeToEdge(statusBarStyle = bar_style, navigationBarStyle = bar_style)
    }
    MaterialTheme(colorScheme = if (is_dark) darkColorScheme() else lightColorScheme()) {
        Surface(modifier = Modifier.fillMaxSize(), content = content)
    }
}
