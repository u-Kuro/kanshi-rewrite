package com.example.kanshi.kernel

import com.example.kanshi.core.FacadeException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val FAILURE_CODE = "core_call"

/**
 * Runs core calls off the screen's thread. `core_dispatcher` must run one call at a time,
 * so that changes and reads happen in the order they were asked for.
 */
class CoreRunner(
    private val scope: CoroutineScope,
    private val core_dispatcher: CoroutineDispatcher,
) {
    private val mutable_failure = MutableStateFlow<FacadeException?>(null)

    /** The last refused or failed call, until the screen dismisses it. */
    val failure: StateFlow<FacadeException?> = mutable_failure.asStateFlow()

    fun dismiss_failure() {
        mutable_failure.value = null
    }

    /** `on_result` runs on the scope's thread, and not at all when the call fails or its job is cancelled. */
    fun <Result> launch(call: () -> Result, on_result: (Result) -> Unit): Job =
        launch_on(core_dispatcher, call, on_result)

    /** For a call that waits for the network, so that the screen's reads do not queue behind it. */
    fun <Result> launch_request(call: () -> Result, on_result: (Result) -> Unit): Job =
        launch_on(Dispatchers.IO, call, on_result)

    /** Runs `action` after a wait. Cancelling the job before then drops it. */
    fun launch_after(wait_milliseconds: Long, action: () -> Unit): Job = scope.launch {
        delay(wait_milliseconds)
        action()
    }

    private fun <Result> launch_on(
        dispatcher: CoroutineDispatcher,
        call: () -> Result,
        on_result: (Result) -> Unit,
    ): Job = scope.launch {
        try {
            on_result(withContext(dispatcher) { call() })
        } catch (refusal_or_failure: FacadeException) {
            FailureLog.report_failure(FAILURE_CODE, refusal_or_failure)
            mutable_failure.value = refusal_or_failure
        }
    }
}
