import type { app_update_decision, notice_dispatcher } from '../kernel';
import { check_for_app_update, read_compiled_version_manifest, type version_manifest_reader_options } from '../slices/app_update';
import { APP_RELEASE_IDENTITY } from './release_identity';

export interface app_update_start_inputs extends Pick<version_manifest_reader_options, 'fetch_file' | 'manifest_storage'> {
  readonly notices: notice_dispatcher;
}

/** Asks once per start whether a newer release exists, and says so on the notice board. */
export function create_app_update_start(inputs: app_update_start_inputs) {
  return (): Promise<app_update_decision | undefined> =>
    check_for_app_update({
      read_manifest: () => read_compiled_version_manifest(inputs),
      installed_release_number: APP_RELEASE_IDENTITY.written_by_release_number,
      notice_run: inputs.notices.begin_run(),
    });
}
