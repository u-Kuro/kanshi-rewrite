import { describe, expect, it } from 'vitest';
import { CONNECTIVITY_OFFLINE, CONNECTIVITY_ONLINE_VIA_OWN_HOST, resolve_label } from '../../../kernel';
import type { connectivity_result } from '../../../kernel';
import { bootstrap_catalog } from './catalog_bootstrap';
import type { catalog_bootstrap_options } from './catalog_bootstrap';
import { BOOTSTRAP_RESULT_KINDS, BOOTSTRAP_STATUS_LABELS, LOCAL_BUILD_STEP_SOURCE } from './catalog_bootstrap_constants';

const COMPILED_MIRROR = 'https://compiled.example/data';
const LEARNED_MIRROR = 'https://learned.example/data';
const EVERY_MIRROR = [COMPILED_MIRROR, LEARNED_MIRROR];
const ONLINE: connectivity_result = { result_kind: CONNECTIVITY_ONLINE_VIA_OWN_HOST, answered_url: COMPILED_MIRROR };
const HUNDRED_MINUTES_59_SECONDS_IN_MILLISECONDS = 6_059_000;
const TOTAL_UNITS = 2;
const FINISHED_UNITS = 1;

function recording_bootstrap(failing_sources: readonly string[], overrides: Partial<catalog_bootstrap_options> = {}) {
  const visited_sources: string[] = [];
  const status_texts: string[] = [];
  function visit(step_source: string): Promise<void> {
    visited_sources.push(step_source);
    return failing_sources.includes(step_source) ? Promise.reject(new Error(`${step_source} is down`)) : Promise.resolve();
  }
  const options: catalog_bootstrap_options = {
    mirror_sources: {
      compiled_mirrors: [COMPILED_MIRROR],
      learned_mirrors: [LEARNED_MIRROR, `${COMPILED_MIRROR}/`],
    },
    check_connection: () => Promise.resolve(ONLINE),
    load_from_mirror: (mirror_url) => visit(mirror_url),
    build_locally: () => visit(LOCAL_BUILD_STEP_SOURCE),
    show_status_text: (status_text) => {
      status_texts.push(status_text);
    },
    read_clock_milliseconds: () => 0,
    ...overrides,
  };
  return { options, visited_sources, status_texts };
}

const EVERY_STEP_SOURCE = [...EVERY_MIRROR, LOCAL_BUILD_STEP_SOURCE];

const LADDER_CASES = [
  {
    title: 'tries each mirror once in order and stops at the first that loads',
    failing_sources: [COMPILED_MIRROR],
    expected_result: { result_kind: BOOTSTRAP_RESULT_KINDS.loaded_from_mirror, step_source: LEARNED_MIRROR },
    expected_visits: EVERY_MIRROR,
  },
  {
    title: 'builds locally after every mirror failed',
    failing_sources: EVERY_MIRROR,
    expected_result: { result_kind: BOOTSTRAP_RESULT_KINDS.built_locally, step_source: LOCAL_BUILD_STEP_SOURCE },
    expected_visits: EVERY_STEP_SOURCE,
  },
  {
    title: 'ends unavailable when the local build fails too',
    failing_sources: EVERY_STEP_SOURCE,
    expected_result: { result_kind: BOOTSTRAP_RESULT_KINDS.unavailable },
    expected_visits: EVERY_STEP_SOURCE,
  },
];

describe('bootstrap_catalog', () => {
  it.each(LADDER_CASES)('$title', async ({ failing_sources, expected_result, expected_visits }) => {
    const { options, visited_sources } = recording_bootstrap(failing_sources);
    const result = await bootstrap_catalog(options);
    expect(result).toMatchObject(expected_result);
    expect(visited_sources).toEqual(expected_visits);
    const failed_sources = 'failed_steps' in result ? result.failed_steps.map((failed_step) => failed_step.step_source) : [];
    expect(failed_sources).toEqual(failing_sources);
  });

  it('tries nothing while offline', async () => {
    const { options, visited_sources } = recording_bootstrap([], {
      check_connection: () => Promise.resolve({ result_kind: CONNECTIVITY_OFFLINE }),
    });
    expect(await bootstrap_catalog(options)).toEqual({ result_kind: BOOTSTRAP_RESULT_KINDS.offline });
    expect(visited_sources).toEqual([]);
  });

  it('shows the estimated time of the running step', async () => {
    let clock_milliseconds = 0;
    const loaded_mirrors: string[] = [];
    const { options, status_texts } = recording_bootstrap([], {
      read_clock_milliseconds: () => clock_milliseconds,
      load_from_mirror: (mirror_url, { tracker, publish_progress }) => {
        loaded_mirrors.push(mirror_url);
        tracker.set_total_units(TOTAL_UNITS);
        clock_milliseconds = HUNDRED_MINUTES_59_SECONDS_IN_MILLISECONDS;
        tracker.record_completed_units(FINISHED_UNITS);
        publish_progress();
        return Promise.resolve();
      },
    });
    await bootstrap_catalog(options);
    const downloading_text = resolve_label(BOOTSTRAP_STATUS_LABELS.mirror);
    expect(loaded_mirrors).toEqual([COMPILED_MIRROR]);
    expect(status_texts).toEqual([downloading_text, `${downloading_text}: 100m 59s`]);
  });
});
