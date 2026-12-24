import { describe, expect, it } from 'vitest';
import { build_authorize_url, find_account_web_host } from './account_web_host';

describe('account web host', () => {
  it('chooses the redirect constant by the address of the page', () => {
    const page_urls = [
      'https://kanshi.vercel.app/#access_token=x',
      'https://u-kuro.github.io/Kanshi-Anime-Recommender',
      'https://u-kuro.github.io/Kanshi-Anime-Recommender/index.html',
      'http://localhost:5173/',
    ];
    expect(page_urls.map((page_url) => find_account_web_host(page_url)?.host_name)).toEqual(['vercel', 'github_pages', 'github_pages', 'localhost']);
  });

  it('chooses none for another host or another project on the same host', () => {
    const page_urls = ['https://example.org/', 'https://u-kuro.github.io/Kanshi-Anime-Recommender-copy/', 'http://localhost:4000/'];
    expect(page_urls.map(find_account_web_host)).toEqual([undefined, undefined, undefined]);
  });

  it('builds the implicit grant address from the client id alone', () => {
    expect(build_authorize_url('123')).toBe('https://anilist.co/api/v2/oauth/authorize?client_id=123&response_type=token');
  });
});
