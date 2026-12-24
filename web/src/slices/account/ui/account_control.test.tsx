import 'fake-indexeddb/auto';
import { flush } from 'solid-js';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MILLISECONDS_PER_SECOND, OUTCOME_OUTAGE_RETRIES_EXHAUSTED, resolve_label, type label_key, type pipeline_outcome } from '../../../kernel';
import { failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { find_labelled_button, mount_view, press_labelled_button, query_labelled_button, type mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { read_account_session, read_pending_sign_in_start } from '../browser/account_store';
import {
  open_account_database,
  open_waiting_database,
  SIGN_IN_STARTED_AT,
  SIGNED_IN_USER_NAME,
  VIEWER_ANSWER,
} from '../browser/account_test_support';
import { build_authorize_url } from '../core/account_web_host';
import { create_reauthentication_state } from '../core/reauthentication_state';
import { AccountControl } from './account_control';

const TEST_CLIENT_ID = 'test_client';
/** The payload says the token ends one second after the epoch. */
const SHORT_LIVED_FRAGMENT = `#access_token=header.${btoa(JSON.stringify({ exp: 1 }))}.signature`;
const UNREADABLE_EXPIRY_FRAGMENT = '#access_token=redirected_test_token';
const mounted_views: mounted_view[] = [];

interface mount_options {
  readonly page_fragment?: string;
  readonly outcomes?: readonly pipeline_outcome[];
  readonly client_id?: string | null;
  readonly now_milliseconds?: number;
}

function mount_account(database: IDBDatabase, options: mount_options = {}) {
  const browser_page = { read_fragment: () => options.page_fragment ?? '', clear_fragment: vi.fn(), leave_to: vi.fn() };
  const raise_reauthentication = vi.fn();
  const reauthentication = create_reauthentication_state(raise_reauthentication);
  const view = mount_view(() => (
    <AccountControl
      database={database}
      pipeline={scripted_pipeline_of(options.outcomes ?? [])}
      client_id={options.client_id === undefined ? TEST_CLIENT_ID : options.client_id}
      browser_page={browser_page}
      reauthentication={reauthentication}
      now_milliseconds={() => options.now_milliseconds ?? SIGN_IN_STARTED_AT}
    />
  ));
  mounted_views.push(view);
  return { browser_page, raise_reauthentication, reauthentication, container_element: view.container_element };
}

async function mount_returned_sign_in(page_fragment = UNREADABLE_EXPIRY_FRAGMENT, now_milliseconds = SIGN_IN_STARTED_AT) {
  const database = await open_waiting_database();
  const mounted_account = mount_account(database, { page_fragment, now_milliseconds, outcomes: [VIEWER_ANSWER] });
  await wait_for_button(mounted_account.container_element, 'sign_out');
  return { database, ...mounted_account };
}

async function wait_for_button(container_element: HTMLElement, button_label: label_key): Promise<void> {
  await vi.waitFor(() => {
    expect(query_labelled_button(container_element, button_label)).toBeDefined();
  });
}

afterEach(() => {
  mounted_views.splice(0).forEach((view) => {
    view.dispose();
  });
});

describe('AccountControl', () => {
  test('marks the sign-in as pending and then leaves for AniList', async () => {
    const database = await open_account_database();
    const { browser_page, container_element } = mount_account(database);
    press_labelled_button(container_element, 'sign_in');
    await vi.waitFor(() => {
      expect(browser_page.leave_to).toHaveBeenCalledExactlyOnceWith(build_authorize_url(TEST_CLIENT_ID));
    });
    await expect(read_pending_sign_in_start(database)).resolves.toBe(SIGN_IN_STARTED_AT);
  });

  test('shows the Viewer name after a returned sign-in until Sign Out removes the token', async () => {
    const { database, browser_page, container_element } = await mount_returned_sign_in();
    expect(browser_page.clear_fragment).toHaveBeenCalledOnce();
    expect(container_element.textContent).toContain(SIGNED_IN_USER_NAME);
    expect(query_labelled_button(container_element, 'sign_in_again')).toBeUndefined();
    press_labelled_button(container_element, 'sign_out');
    await wait_for_button(container_element, 'sign_in');
    await expect(read_account_session(database)).resolves.toBeNull();
  });

  test('offers Sign In Again once a signed-in request needs it', async () => {
    const { reauthentication, container_element } = await mount_returned_sign_in();
    reauthentication.require_reauthentication();
    flush();
    expect(query_labelled_button(container_element, 'sign_in_again')).toBeDefined();
  });

  test('offers Sign In Again and raises the notice for an expired session', async () => {
    const { raise_reauthentication, container_element } = await mount_returned_sign_in(SHORT_LIVED_FRAGMENT, 2 * MILLISECONDS_PER_SECOND);
    await wait_for_button(container_element, 'sign_in_again');
    expect(raise_reauthentication).toHaveBeenCalledOnce();
    expect(container_element.textContent).toContain(resolve_label('sign_in_expired'));
  });

  test('disables Sign In and says why on an address without an AniList application', async () => {
    const { container_element } = mount_account(await open_account_database(), { client_id: null });
    expect(find_labelled_button(container_element, 'sign_in').disabled).toBe(true);
    expect(container_element.textContent).toContain(resolve_label('sign_in_unavailable'));
  });

  test('says so when the returned token gets no Viewer answer', async () => {
    const database = await open_waiting_database();
    const outcomes = [failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED)];
    const { container_element } = mount_account(database, { page_fragment: UNREADABLE_EXPIRY_FRAGMENT, outcomes });
    await vi.waitFor(() => {
      expect(container_element.querySelector('[role="alert"]')?.textContent).toBe(resolve_label('sign_in_failed'));
    });
  });
});
