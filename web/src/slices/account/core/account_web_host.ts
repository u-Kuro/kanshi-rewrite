import { ACCOUNT_WEB_HOSTS, ANILIST_AUTHORIZE_URL, AUTHORIZE_CLIENT_PARAMETER, AUTHORIZE_RESPONSE_PARAMETER, AUTHORIZE_RESPONSE_TOKEN } from './account_constants';

export type account_web_host = (typeof ACCOUNT_WEB_HOSTS)[number];

/** The host the page runs on, or undefined on any other address, where sign-in cannot return to the app. */
export function find_account_web_host(page_url: string): account_web_host | undefined {
  const page_address = new URL(page_url);
  return ACCOUNT_WEB_HOSTS.find((web_host) => {
    const redirect_address = new URL(web_host.redirect_url);
    return page_address.origin === redirect_address.origin && `${page_address.pathname}/`.startsWith(redirect_address.pathname);
  });
}

export function build_authorize_url(client_id: string): string {
  const authorize_address = new URL(ANILIST_AUTHORIZE_URL);
  authorize_address.searchParams.set(AUTHORIZE_CLIENT_PARAMETER, client_id);
  authorize_address.searchParams.set(AUTHORIZE_RESPONSE_PARAMETER, AUTHORIZE_RESPONSE_TOKEN);
  return authorize_address.href;
}
