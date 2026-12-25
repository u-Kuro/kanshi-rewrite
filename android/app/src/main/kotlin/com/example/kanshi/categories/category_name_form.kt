package com.example.kanshi.categories

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.example.kanshi.R
import com.example.kanshi.kernel.FILL_REMAINING_WEIGHT
import com.example.kanshi.kernel.labelled_text_field
import com.example.kanshi.kernel.screen_spacing

/** A name field and its button. A blank name is kept in the field and saves nothing. */
@Composable
fun category_name_form(
    initial_name: String,
    @StringRes save_label: Int,
    on_save: (typed_name: String) -> Unit,
) {
    var typed_name by rememberSaveable { mutableStateOf(initial_name) }
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = screen_spacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        labelled_text_field(
            label = R.string.category_name,
            typed_text = typed_name,
            on_type = { typed_name = it },
            modifier = Modifier.weight(FILL_REMAINING_WEIGHT),
        )
        TextButton(
            enabled = usable_category_name(typed_name) != null,
            onClick = {
                on_save(typed_name)
                typed_name = initial_name
            },
        ) {
            Text(text = stringResource(save_label))
        }
    }
}
