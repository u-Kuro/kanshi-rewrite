package com.example.kanshi.kernel

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource

@Composable
fun loading_indicator() {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

/** One failure and, when there is something to do about it, the button that does it. */
@Composable
fun failure_banner(
    @StringRes message: Int,
    @StringRes action_label: Int? = null,
    on_action: () -> Unit = {},
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(screen_spacing),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = stringResource(message),
            color = MaterialTheme.colorScheme.error,
            modifier = Modifier.weight(FILL_REMAINING_WEIGHT),
        )
        if (action_label != null) {
            TextButton(onClick = on_action) { Text(text = stringResource(action_label)) }
        }
    }
}
