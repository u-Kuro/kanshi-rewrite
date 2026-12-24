import * as valibot from 'valibot';

/** Every fixture under the contracts folder; load_fixture finds one by its file name. */
const raw_fixture_texts = import.meta.glob('../../../../contracts/**/fixtures/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export function load_fixture(fixture_file_name: string): unknown {
  const matching_path = Object.keys(raw_fixture_texts).find((fixture_path) => fixture_path.endsWith(`/${fixture_file_name}`));
  if (matching_path === undefined) {
    throw new Error(`fixture file not found: ${fixture_file_name}`);
  }
  return JSON.parse(valibot.parse(valibot.string(), raw_fixture_texts[matching_path]));
}
