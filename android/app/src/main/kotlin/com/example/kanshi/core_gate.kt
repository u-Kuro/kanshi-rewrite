package com.example.kanshi

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.example.kanshi.core.FacadeException
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.kernel.FailureLog
import com.example.kanshi.kernel.failure_banner
import com.example.kanshi.kernel.loading_indicator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val FAILURE_CODE = "store_open"

private sealed interface CoreOpening {
    data object InProgress : CoreOpening

    data class Opened(val core: KanshiCoreInterface) : CoreOpening

    data class Refused(val refusal: FacadeException) : CoreOpening
}

/** Shows `content` once the store is open, and before that why it is not. */
@Composable
fun core_gate(
    application: KanshiApplication,
    modifier: Modifier = Modifier,
    content: @Composable (KanshiCoreInterface) -> Unit,
) {
    var attempt_number by remember { mutableIntStateOf(0) }
    val opening by produceState<CoreOpening>(CoreOpening.InProgress, application, attempt_number) {
        value = CoreOpening.InProgress
        value = withContext(Dispatchers.IO) {
            try {
                CoreOpening.Opened(application.open_core())
            } catch (refusal: FacadeException) {
                FailureLog.report_failure(FAILURE_CODE, refusal)
                CoreOpening.Refused(refusal)
            }
        }
    }
    Box(modifier = modifier.fillMaxSize()) {
        when (val current_opening = opening) {
            CoreOpening.InProgress -> loading_indicator()
            is CoreOpening.Opened -> content(current_opening.core)
            is CoreOpening.Refused -> if (current_opening.refusal is FacadeException.NewerRelease) {
                failure_banner(R.string.app_data_newer_version)
            } else {
                failure_banner(R.string.app_data_unreadable, R.string.retry_action) { attempt_number++ }
            }
        }
    }
}
