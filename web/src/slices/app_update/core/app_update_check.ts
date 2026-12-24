import * as valibot from 'valibot';
import { APP_UPDATE_STATUS_CURRENT, decide_app_update, format_version_schema, release_number_schema, resolve_label } from '../../../kernel';
import type { app_update_decision, notice_run, release_number } from '../../../kernel';
import { APP_UPDATE_NOTICE_CAUSE, APP_UPDATE_NOTICES } from './app_update_check_constants';

/** Only what the decision needs. Fields a later release adds are ignored, so an old build can still learn that it must update. */
const update_manifest_facts_schema = valibot.object({
  release_number: release_number_schema,
  minimum_release_number: release_number_schema,
  initial_data_format_version: format_version_schema,
});

export interface app_update_check_options {
  /** Reads the version manifest from the release host and rejects when no host answers. */
  readonly read_manifest: () => Promise<unknown>;
  readonly installed_release_number: release_number;
  readonly notice_run: notice_run;
}

async function read_decision(options: app_update_check_options): Promise<app_update_decision | undefined> {
  try {
    const checked_manifest = valibot.safeParse(update_manifest_facts_schema, await options.read_manifest());
    return checked_manifest.success
      ? decide_app_update({ installed_release_number: options.installed_release_number, manifest: checked_manifest.output })
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Raises one notice when the manifest names a newer release. An unreachable or unreadable manifest stays silent and gives no decision:
 * being offline is reported by the connectivity check, not here.
 */
export async function check_for_app_update(options: app_update_check_options): Promise<app_update_decision | undefined> {
  const update_decision = await read_decision(options);
  if (update_decision !== undefined && update_decision.status !== APP_UPDATE_STATUS_CURRENT) {
    const { label, severity } = APP_UPDATE_NOTICES[update_decision.status];
    options.notice_run.dispatch_notice({ cause: APP_UPDATE_NOTICE_CAUSE, message: resolve_label(label), severity });
  }
  return update_decision;
}
