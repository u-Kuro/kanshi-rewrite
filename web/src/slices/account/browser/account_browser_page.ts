/** What the account needs of the page it runs in. */
export interface account_browser_page {
  readonly read_fragment: () => string;
  /** Takes the fragment out of the address bar without adding a history entry. */
  readonly clear_fragment: () => void;
  readonly leave_to: (page_url: string) => void;
}

export function create_account_browser_page(page_window: Window): account_browser_page {
  return {
    read_fragment: () => page_window.location.hash,
    clear_fragment: () => {
      const { pathname, search } = page_window.location;
      page_window.history.replaceState(page_window.history.state, '', `${pathname}${search}`);
    },
    leave_to: (page_url) => {
      page_window.location.assign(page_url);
    },
  };
}
