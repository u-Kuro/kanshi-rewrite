import { SUPPORTED_CONTAINER_FORMAT_VERSIONS } from '../contracts/contract_constants';
import type { release_number } from '../contracts/contract_primitives';
import type { version_manifest } from '../contracts/version_manifest';
import {
  APP_UPDATE_STATUS_AVAILABLE,
  APP_UPDATE_STATUS_CURRENT,
  APP_UPDATE_STATUS_REQUIRED,
  type app_update_status,
} from './app_update_constants';

export type app_update_manifest_facts = Pick<
  version_manifest,
  'release_number' | 'minimum_release_number' | 'initial_data_format_version'
>;

export type app_update_facts = {
  readonly installed_release_number: release_number;
  readonly manifest: app_update_manifest_facts;
};

export type app_update_decision = {
  readonly status: app_update_status;
  readonly initial_data_usable: boolean;
  readonly should_ask_to_update: boolean;
  readonly should_build_catalog_locally: boolean;
};

const is_supported_format_version = (format_version: number): boolean =>
  SUPPORTED_CONTAINER_FORMAT_VERSIONS.some((supported_version) => supported_version === format_version);

const classify_update_status = (update_facts: app_update_facts): app_update_status => {
  if (update_facts.installed_release_number < update_facts.manifest.minimum_release_number) {
    return APP_UPDATE_STATUS_REQUIRED;
  }
  if (update_facts.manifest.release_number > update_facts.installed_release_number) {
    return APP_UPDATE_STATUS_AVAILABLE;
  }
  return APP_UPDATE_STATUS_CURRENT;
};

export const decide_app_update = (update_facts: app_update_facts): app_update_decision => {
  const update_status = classify_update_status(update_facts);
  const initial_data_usable = is_supported_format_version(update_facts.manifest.initial_data_format_version);
  return {
    status: update_status,
    initial_data_usable,
    should_ask_to_update: update_status !== APP_UPDATE_STATUS_CURRENT,
    should_build_catalog_locally: !initial_data_usable,
  };
};
