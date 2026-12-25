package com.example.kanshi.kernel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.R

/** The button that leaves the view in front. */
@Composable
fun close_button(on_close: () -> Unit) {
    TextButton(onClick = on_close) { Text(text = stringResource(R.string.close_action)) }
}

/** A one-line text field under its label. The caller keeps the typed text, so the cursor does not wait for a flow. */
@Composable
fun labelled_text_field(
    label: Int,
    typed_text: String,
    on_type: (String) -> Unit,
    modifier: Modifier = Modifier,
    keyboard_type: KeyboardType = KeyboardType.Text,
) {
    OutlinedTextField(
        value = typed_text,
        onValueChange = on_type,
        label = { Text(text = stringResource(label)) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard_type),
        modifier = modifier,
    )
}

/** The title of a screen opened from the lists, with its close button. */
@Composable
fun screen_header(title: Int, on_close: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = screen_spacing),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = stringResource(title), style = MaterialTheme.typography.titleLarge)
        close_button(on_close)
    }
}

/** A scrolling column with the screen's spacing around and between its items. */
@Composable
fun spaced_lazy_column(list_state: LazyListState = rememberLazyListState(), content: LazyListScope.() -> Unit) {
    LazyColumn(
        state = list_state,
        contentPadding = PaddingValues(screen_spacing),
        verticalArrangement = Arrangement.spacedBy(screen_spacing),
        content = content,
    )
}

/** Shown while a first read is out. One that failed has nothing to wait for; the banner above says so. */
@Composable
fun first_read_indicator(runner: CoreRunner) {
    val failure by runner.failure.collectAsStateWithLifecycle()
    if (failure == null) loading_indicator()
}
