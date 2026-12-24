// node publish.mjs fetch-previous --file <path>   |   node publish.mjs publish --file <path> [--dry-run]
// Reads GITHUB_TOKEN, GITHUB_REPOSITORY and GITHUB_API_URL, which GitHub Actions sets (the token by the workflow).
// KANSHI_LOCAL_RELEASE_FOLDER, when set, keeps the releases in that folder instead (for nektos/act).
import { parseArgs } from 'node:util';
import { create_github_releases } from './github_releases.mjs';
import { fetch_published_data, publish_initial_data } from './initial_data_publisher.mjs';
import { create_local_releases } from './local_releases.mjs';

const DRY_RUN_OPTION = 'dry-run';
const PUBLIC_API_URL = 'https://api.github.com';
const USAGE_MESSAGE = 'usage: publish.mjs <fetch-previous|publish> --file <path> [--dry-run]';

function require_value(value) {
  if (!value) {
    throw new Error(USAGE_MESSAGE);
  }
  return value;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { file: { type: 'string' }, [DRY_RUN_OPTION]: { type: 'boolean' } },
});
const [command_name] = positionals;
const file_path = require_value(values.file);
const local_release_folder = process.env.KANSHI_LOCAL_RELEASE_FOLDER;
const github = local_release_folder
  ? create_local_releases(local_release_folder)
  : create_github_releases({
      api_url: process.env.GITHUB_API_URL ?? PUBLIC_API_URL,
      repository: require_value(process.env.GITHUB_REPOSITORY),
      token: require_value(process.env.GITHUB_TOKEN),
    });
if (command_name === 'publish') {
  await publish_initial_data({ github, file_path, dry_run: values[DRY_RUN_OPTION] === true, log: console.log });
} else if (command_name === 'fetch-previous') {
  console.log((await fetch_published_data({ github, output_path: file_path })) ? 'fetched' : 'nothing published yet');
} else {
  throw new Error(USAGE_MESSAGE);
}
