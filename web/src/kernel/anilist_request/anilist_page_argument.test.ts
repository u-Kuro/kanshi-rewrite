import { describe, expect, it } from 'vitest';

const query_texts = import.meta.glob<string>('../../../../contracts/anilist/*.graphql', { query: '?raw', import: 'default', eager: true });
const PAGE_ARGUMENT_PATTERN = /\bpage\s*:|\$page\b/u;

describe('AniList query documents', () => {
  it('never send the page argument, which AniList only accepts for a few pages', () => {
    const offending_paths = Object.entries(query_texts).filter(([, query_text]) => PAGE_ARGUMENT_PATTERN.test(query_text));
    expect(offending_paths.map(([path]) => path)).toEqual([]);
    expect(Object.keys(query_texts).length).toBeGreaterThan(0);
  });
});
