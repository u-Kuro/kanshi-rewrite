import { SUPPORTED_CONTAINER_FORMAT_VERSIONS } from '../contracts/contract_constants';
import { format_version_schema, release_number_schema } from '../contracts/contract_primitives';
import * as valibot from 'valibot';
import { describe, expect, test } from 'vitest';
import {
  type app_update_status,
  APP_UPDATE_STATUS_REQUIRED,
  APP_UPDATE_STATUS_AVAILABLE,
  APP_UPDATE_STATUS_CURRENT,
} from './app_update_constants';
import { decide_app_update, type app_update_decision } from './app_update_decision';

const BELOW_MINIMUM_RELEASE = 150;
const MINIMUM_RELEASE = 200;
const BETWEEN_RELEASE = 250;
const NEWEST_RELEASE = 300;
const SUPPORTED_FORMAT_VERSION = SUPPORTED_CONTAINER_FORMAT_VERSIONS[0];
const NEWER_FORMAT_VERSION = 99;

const release_of = (raw_release_number: number) => valibot.parse(release_number_schema, raw_release_number);

const decide_for = (installed_release: number, format_version: number): app_update_decision =>
  decide_app_update({
    installed_release_number: release_of(installed_release),
    manifest: {
      release_number: release_of(NEWEST_RELEASE),
      minimum_release_number: release_of(MINIMUM_RELEASE),
      initial_data_format_version: valibot.parse(format_version_schema, format_version),
    },
  });

const expect_unusable_initial_data = (decision: app_update_decision): void => {
  expect(decision.initial_data_usable).toBe(false);
  expect(decision.should_build_catalog_locally).toBe(true);
};

type status_case = {
  readonly label: string;
  readonly installed_release: number;
  readonly expected_status: app_update_status;
  readonly expected_ask: boolean;
};

const STATUS_CASES: readonly status_case[] = [
  {
    label: 'the newest release is current',
    installed_release: NEWEST_RELEASE,
    expected_status: APP_UPDATE_STATUS_CURRENT,
    expected_ask: false,
  },
  {
    label: 'an older release has an update available',
    installed_release: BETWEEN_RELEASE,
    expected_status: APP_UPDATE_STATUS_AVAILABLE,
    expected_ask: true,
  },
  {
    label: 'exactly the minimum release is not required',
    installed_release: MINIMUM_RELEASE,
    expected_status: APP_UPDATE_STATUS_AVAILABLE,
    expected_ask: true,
  },
  {
    label: 'below the minimum release requires an update',
    installed_release: BELOW_MINIMUM_RELEASE,
    expected_status: APP_UPDATE_STATUS_REQUIRED,
    expected_ask: true,
  },
];

describe('decide_app_update', () => {
  test.each(STATUS_CASES)('$label', ({ installed_release, expected_status, expected_ask }) => {
    const decision = decide_for(installed_release, SUPPORTED_FORMAT_VERSION);
    expect(decision.status).toBe(expected_status);
    expect(decision.should_ask_to_update).toBe(expected_ask);
  });

  test('a supported format keeps the downloaded initial data usable', () => {
    const decision = decide_for(NEWEST_RELEASE, SUPPORTED_FORMAT_VERSION);
    expect(decision.initial_data_usable).toBe(true);
    expect(decision.should_build_catalog_locally).toBe(false);
  });

  test('a newer format on a current app is unusable and asks for nothing', () => {
    const current_app_decision = decide_for(NEWEST_RELEASE, NEWER_FORMAT_VERSION);
    expect_unusable_initial_data(current_app_decision);
    expect(current_app_decision.should_ask_to_update).toBe(false);
  });

  test('a newer format with an update available also asks to update', () => {
    const outdated_app_decision = decide_for(BETWEEN_RELEASE, NEWER_FORMAT_VERSION);
    expect_unusable_initial_data(outdated_app_decision);
    expect(outdated_app_decision.should_ask_to_update).toBe(true);
  });

  test('the status follows release numbers only, never the format', () => {
    const required_decision = decide_for(BELOW_MINIMUM_RELEASE, NEWER_FORMAT_VERSION);
    expect(required_decision.status).toBe(APP_UPDATE_STATUS_REQUIRED);
  });
});
