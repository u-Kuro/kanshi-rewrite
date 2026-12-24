// The few GitHub release calls the publisher needs (REST API).
const API_VERSION = '2026-03-10';
const RELEASES_PER_PAGE = 100;
const POST_METHOD = 'POST';
const DELETE_METHOD = 'DELETE';

export function create_github_releases({ api_url, repository, token }) {
  async function send(url, request = {}) {
    const response = await fetch(url, {
      ...request,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': API_VERSION,
        ...request.headers,
      },
    });
    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status} to ${request.method ?? 'GET'} ${url}`);
    }
    return response;
  }
  const repository_url = `${api_url}/repos/${repository}`;
  const release_url = (release) => `${repository_url}/releases/${release.id}`;
  const send_json = async (url, method, body) => (await send(url, { method, body: JSON.stringify(body) })).json();
  return {
    list_releases: async () => (await send(`${repository_url}/releases?per_page=${RELEASES_PER_PAGE}`)).json(),
    create_draft: (tag_name) => send_json(`${repository_url}/releases`, POST_METHOD, { tag_name, name: tag_name, draft: true }),
    upload_asset: async (release, asset_name, bytes) => {
      const [upload_url] = release.upload_url.split('{');
      const response = await send(`${upload_url}?name=${encodeURIComponent(asset_name)}`, {
        method: POST_METHOD,
        headers: { 'Content-Type': 'application/gzip' },
        body: bytes,
      });
      return response.json();
    },
    publish_release: (release) => send_json(release_url(release), 'PATCH', { draft: false, make_latest: 'true' }),
    delete_release: (release) => send(release_url(release), { method: DELETE_METHOD }),
    delete_tag: (tag_name) => send(`${repository_url}/git/refs/tags/${tag_name}`, { method: DELETE_METHOD }),
    download_asset: async (asset) => Buffer.from(await (await send(asset.url, { headers: { Accept: 'application/octet-stream' } })).arrayBuffer()),
  };
}
