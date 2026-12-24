import * as valibot from 'valibot';
import { MINIMUM_ABOVE_RELEASE_MESSAGE } from './contract_constants';
import {
  format_version_schema,
  https_url_schema,
  release_label_schema,
  release_number_schema,
  sha256_hex_schema,
} from './contract_primitives';

export const android_release_schema = valibot.strictObject({
  apk_url: https_url_schema,
  apk_sha256: sha256_hex_schema,
});

/** Full file addresses, tried from first to last. */
const data_file_urls_schema = valibot.pipe(valibot.array(https_url_schema), valibot.minLength(1));

export const version_manifest_schema = valibot.pipe(
  valibot.strictObject({
    release_label: release_label_schema,
    release_number: release_number_schema,
    minimum_release_number: release_number_schema,
    initial_data_format_version: format_version_schema,
    web_initial_data_urls: data_file_urls_schema,
    android_initial_data_urls: data_file_urls_schema,
    android: android_release_schema,
  }),
  valibot.check(
    (candidate_manifest) => candidate_manifest.minimum_release_number <= candidate_manifest.release_number,
    MINIMUM_ABOVE_RELEASE_MESSAGE,
  ),
);
export type version_manifest = valibot.InferOutput<typeof version_manifest_schema>;
