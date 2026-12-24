export const ACCOUNT_STORE_NAME = 'account_records';
export const ACCOUNT_KEY_PATH = 'record_key';

/** One store holds both records, so a sign-in swaps the pending mark for the session in one transaction. */
export const ACCOUNT_RECORD_KEY = { session: 'account_session', pending_sign_in: 'pending_sign_in' } as const;
