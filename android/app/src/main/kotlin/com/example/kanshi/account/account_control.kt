package com.example.kanshi.account

import android.content.ActivityNotFoundException
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.kanshi.R
import com.example.kanshi.kernel.failure_banner
import com.example.kanshi.kernel.screen_spacing

/** Signing in and out, and who is signed in. */
@Composable
fun account_control(account: AccountStateHolder) {
    val account_state by account.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val sign_in = {
        account.begin_sign_in { address ->
            try {
                CustomTabsIntent.Builder().build().launchUrl(context, Uri.parse(address))
            } catch (_: ActivityNotFoundException) {
                account.report_sign_in_failure()
            }
        }
    }
    val summary = account_state.summary
    Column {
        if (account_state.has_sign_in_failed) {
            failure_banner(R.string.sign_in_failed, R.string.close_action, account::dismiss_sign_in_failure)
        }
        if (account_state.needs_sign_in_again) {
            failure_banner(R.string.reauthentication_notice, R.string.sign_in_again, sign_in)
        }
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = screen_spacing),
            horizontalArrangement = Arrangement.spacedBy(screen_spacing),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (summary == null) {
                TextButton(onClick = sign_in) { Text(text = stringResource(R.string.sign_in)) }
            } else {
                Text(text = summary.userName)
                TextButton(onClick = account::sign_out) { Text(text = stringResource(R.string.sign_out)) }
            }
        }
    }
}
