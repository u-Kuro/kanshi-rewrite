import { createEffect, createSignal, Show } from 'solid-js';
import { resolve_label, type anilist_request_pipeline } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import type { account_browser_page } from '../browser/account_browser_page';
import { mark_sign_in_pending, read_account_session, sign_out } from '../browser/account_store';
import { complete_sign_in } from '../browser/sign_in_completion';
import { is_token_expired, read_redirect_token } from '../core/access_token';
import { SIGN_IN_OUTCOME } from '../core/account_constants';
import type { account_session_record } from '../core/account_record';
import { build_authorize_url } from '../core/account_web_host';
import type { reauthentication_state } from '../core/reauthentication_state';

export interface account_control_props {
  readonly database: IDBDatabase;
  readonly pipeline: anilist_request_pipeline;
  /** The client id of the AniList application for this address, or null where none is registered. */
  readonly client_id: string | null;
  readonly browser_page: account_browser_page;
  readonly reauthentication: reauthentication_state;
  readonly now_milliseconds: () => number;
}

/** The account corner (U4): Sign In, or the signed-in name with Sign Out. Also finishes a sign-in that returns to the page. */
export function AccountControl(props: account_control_props) {
  const [session, set_session] = createSignal<account_session_record | null>(null);
  const [is_reauthentication_required, set_reauthentication_required] = createSignal(false);
  const [has_sign_in_failed, set_sign_in_failed] = createSignal(false);

  async function reload_session(): Promise<void> {
    const stored_session = await read_account_session(props.database);
    set_session(stored_session);
    // Told on opening the app, not only when a save fails.
    if (stored_session !== null && is_token_expired(stored_session.expires_at_milliseconds, props.now_milliseconds())) {
      props.reauthentication.require_reauthentication();
    }
  }

  async function finish_returned_sign_in(): Promise<void> {
    const page_fragment = props.browser_page.read_fragment();
    if (read_redirect_token(page_fragment) === undefined) {
      return;
    }
    // The token leaves the address bar before anything waits (D34).
    props.browser_page.clear_fragment();
    const { database, pipeline } = props;
    const outcome = await complete_sign_in({ database, pipeline, page_fragment, now_milliseconds: props.now_milliseconds() });
    if (outcome === SIGN_IN_OUTCOME.signed_in) {
      props.reauthentication.clear_reauthentication();
    }
    set_sign_in_failed(outcome === SIGN_IN_OUTCOME.failed);
  }

  async function start_sign_in(): Promise<void> {
    const { client_id } = props;
    if (client_id === null) {
      return;
    }
    set_sign_in_failed(false);
    await mark_sign_in_pending(props.database, props.now_milliseconds());
    props.browser_page.leave_to(build_authorize_url(client_id));
  }

  async function end_session(): Promise<void> {
    set_sign_in_failed(false);
    await sign_out(props.database);
    props.reauthentication.clear_reauthentication();
    await reload_session();
  }

  function press_sign_in(): void {
    void start_sign_in();
  }

  function needs_sign_in_again(): boolean {
    const current_session = session();
    if (current_session === null) {
      return false;
    }
    return is_reauthentication_required() || is_token_expired(current_session.expires_at_milliseconds, props.now_milliseconds());
  }

  createEffect(
    () => props.reauthentication,
    (reauthentication) => {
      set_reauthentication_required(reauthentication.is_reauthentication_required());
      return reauthentication.watch_reauthentication(set_reauthentication_required);
    },
  );
  createEffect(
    () => props.database,
    () => {
      void finish_returned_sign_in().then(reload_session);
    },
  );

  return (
    <div>
      <Show
        when={session() !== null}
        fallback={<LabelledButton label="sign_in" is_disabled={props.client_id === null} on_press={press_sign_in} />}
      >
        <span>{session()?.user_name}</span>
        <Show when={needs_sign_in_again()}>
          <span>{resolve_label('sign_in_expired')}</span>
          <LabelledButton label="sign_in_again" is_disabled={props.client_id === null} on_press={press_sign_in} />
        </Show>
        <LabelledButton
          label="sign_out"
          on_press={() => {
            void end_session();
          }}
        />
      </Show>
      <Show when={props.client_id === null}>
        <p>{resolve_label('sign_in_unavailable')}</p>
      </Show>
      <Show when={has_sign_in_failed()}>
        <p role="alert">{resolve_label('sign_in_failed')}</p>
      </Show>
    </div>
  );
}
