package com.example.kanshi.account

import com.example.kanshi.core.AccountSignInInterface
import com.example.kanshi.core.AccountSummary
import com.example.kanshi.core.KanshiCoreInterface
import com.example.kanshi.core.SignInResult
import com.example.kanshi.kernel.CoreRunner
import com.example.kanshi.kernel.SystemClock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** The AniList application of the Android app. Its saved redirect address is the one in the manifest. */
private const val ANILIST_CLIENT_ID = "60556"

data class AccountUiState(
    /** `null` when nobody is signed in. */
    val summary: AccountSummary? = null,
    val has_sign_in_failed: Boolean = false,
    /** AniList refused the token although it has not run out. */
    val is_token_refused: Boolean = false,
) {
    val needs_sign_in_again: Boolean get() = summary != null && (summary.isExpired || is_token_refused)
}

/** Who is signed in, and the AniList sign-in through the browser. */
class AccountStateHolder(
    private val core: KanshiCoreInterface,
    private val account_sign_in: AccountSignInInterface,
    private val runner: CoreRunner,
    private val on_signed_in: () -> Unit,
) {
    private val platform_clock = SystemClock()
    private val mutable_state = MutableStateFlow(AccountUiState())
    val state: StateFlow<AccountUiState> = mutable_state.asStateFlow()

    fun load() {
        runner.launch({ core.readAccountSummary(platform_clock.nowMilliseconds()) }) { summary ->
            mutable_state.update { it.copy(summary = summary) }
        }
    }

    /** `open_address` gets the sign-in page on the screen's thread. */
    fun begin_sign_in(open_address: (String) -> Unit) {
        dismiss_sign_in_failure()
        runner.launch({ account_sign_in.beginSignIn(ANILIST_CLIENT_ID) }, open_address)
    }

    fun complete_sign_in(redirect_fragment: String) {
        runner.launch_request({ account_sign_in.completeSignIn(redirect_fragment) }) { result ->
            if (result == SignInResult.FAILED) report_sign_in_failure()
            if (result == SignInResult.SIGNED_IN) {
                forget_token_refusal()
                on_signed_in()
            }
            load()
        }
    }

    fun sign_out() {
        runner.launch(core::signOutAccount) {
            forget_token_refusal()
            load()
        }
    }

    fun require_sign_in() {
        mutable_state.update { it.copy(is_token_refused = true) }
    }

    private fun forget_token_refusal() {
        mutable_state.update { it.copy(is_token_refused = false) }
    }

    fun report_sign_in_failure() {
        mutable_state.update { it.copy(has_sign_in_failed = true) }
    }

    fun dismiss_sign_in_failure() {
        mutable_state.update { it.copy(has_sign_in_failed = false) }
    }
}
