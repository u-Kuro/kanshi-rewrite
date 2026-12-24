export type file_fetch = (file_url: string, init: { readonly signal: AbortSignal; readonly method?: 'HEAD'; readonly cache?: 'no-store' }) => Promise<Response>;
