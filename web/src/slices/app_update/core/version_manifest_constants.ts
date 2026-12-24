import { WEB_APP_ADDRESSES } from '../../../kernel';

/** Where the link file sits in the repository and on each published site. */
const VERSION_MANIFEST_PATH = 'contracts/version/manifest.json';

/** The link file addresses built into the app, tried from first to last. */
export const COMPILED_VERSION_MANIFEST_URLS: readonly string[] = [
  `https://raw.githubusercontent.com/u-kuro/Kanshi-Anime-Recommender/main/${VERSION_MANIFEST_PATH}`,
  `${WEB_APP_ADDRESSES.vercel}${VERSION_MANIFEST_PATH}`,
  `${WEB_APP_ADDRESSES.github_pages}${VERSION_MANIFEST_PATH}`,
];

export const VERSION_MANIFEST_TIMEOUT_MILLISECONDS = 8_000;

export const LAST_GOOD_MANIFEST_STORAGE_KEY = 'kanshi.version_manifest';
export const LAST_GOOD_MANIFEST_FORMAT_VERSION = 1;
