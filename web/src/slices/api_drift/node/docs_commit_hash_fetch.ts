import * as valibot from 'valibot';
import { commit_hash_schema } from '../core/drift_records';
import { COMMIT_HASH_MEDIA_TYPE, DOCS_HEAD_URL } from './drift_cli_constants';

/** The newest commit of the AniList documentation, or undefined when GitHub does not tell. */
export async function fetch_docs_commit_hash(send_fetch: typeof fetch, access_token: string | undefined): Promise<string | undefined> {
  try {
    const response = await send_fetch(DOCS_HEAD_URL, {
      headers: { accept: COMMIT_HASH_MEDIA_TYPE, ...(access_token ? { authorization: `Bearer ${access_token}` } : {}) },
    });
    const commit_hash = valibot.safeParse(commit_hash_schema, (await response.text()).trim());
    return response.ok && commit_hash.success ? commit_hash.output : undefined;
  } catch {
    return undefined;
  }
}
