import { describe, expect, test } from 'vitest';
import {
  NOTICE_OUTCOME_CAUSE_ALREADY_NOTICED_IN_RUN,
  NOTICE_OUTCOME_DUPLICATE,
  NOTICE_OUTCOME_PRESENTED,
  NOTICE_OUTCOME_SILENCED,
  NOTICE_SEVERITY_WARNING,
} from './notice_constants';
import type { notice, notice_outcome } from './notice_contract';
import { create_notice_dispatcher } from './notice_dispatcher';
import type { notice_run } from './notice_dispatcher';

const CAUSE_SIGN_IN_EXPIRED = 'sign_in_expired';
const CAUSE_CATALOG_REFRESH_FAILED = 'catalog_refresh_failed';

function build_notice(cause: string, message: string): notice {
  return { cause, message, severity: NOTICE_SEVERITY_WARNING };
}

const SIGN_IN_EXPIRED_NOTICE = build_notice(CAUSE_SIGN_IN_EXPIRED, 'Sign In Expired');
const SIGN_IN_FAILED_AGAIN_NOTICE = build_notice(CAUSE_SIGN_IN_EXPIRED, 'Sign In Failed Again');
const CATALOG_REFRESH_FAILED_NOTICE = build_notice(CAUSE_CATALOG_REFRESH_FAILED, 'Catalog Refresh Failed');
const EMPTY_MESSAGE_NOTICE = build_notice(CAUSE_SIGN_IN_EXPIRED, '');

interface scenario_step {
  /** Steps that share a label are dispatched inside one run. */
  readonly run_label: string;
  readonly notice: notice;
  readonly expected_outcome: notice_outcome;
  readonly dismiss_cause_first: string | null;
}

interface scenario {
  readonly title: string;
  readonly relevant_causes: readonly string[];
  readonly steps: readonly scenario_step[];
  readonly expected_presented: readonly notice[];
}

function step_of(
  run_label: string,
  notice: notice,
  expected_outcome: notice_outcome,
  dismiss_cause_first: string | null = null,
): scenario_step {
  return { run_label, notice, expected_outcome, dismiss_cause_first };
}

const SCENARIOS: readonly scenario[] = [
  {
    title: 'presents once, drops the identical notice while it is active, shows it again after dismissal',
    relevant_causes: [CAUSE_SIGN_IN_EXPIRED],
    steps: [
      step_of('first run', SIGN_IN_EXPIRED_NOTICE, NOTICE_OUTCOME_PRESENTED),
      step_of('second run', SIGN_IN_EXPIRED_NOTICE, NOTICE_OUTCOME_DUPLICATE),
      step_of('third run', SIGN_IN_EXPIRED_NOTICE, NOTICE_OUTCOME_PRESENTED, CAUSE_SIGN_IN_EXPIRED),
    ],
    expected_presented: [SIGN_IN_EXPIRED_NOTICE, SIGN_IN_EXPIRED_NOTICE],
  },
  {
    title: 'drops a second notice of one cause in one run and lets the next run through',
    relevant_causes: [CAUSE_SIGN_IN_EXPIRED, CAUSE_CATALOG_REFRESH_FAILED],
    steps: [
      step_of('only run', SIGN_IN_EXPIRED_NOTICE, NOTICE_OUTCOME_PRESENTED),
      step_of('only run', SIGN_IN_FAILED_AGAIN_NOTICE, NOTICE_OUTCOME_CAUSE_ALREADY_NOTICED_IN_RUN),
      step_of('only run', CATALOG_REFRESH_FAILED_NOTICE, NOTICE_OUTCOME_PRESENTED),
      step_of('next run', SIGN_IN_FAILED_AGAIN_NOTICE, NOTICE_OUTCOME_PRESENTED),
    ],
    expected_presented: [SIGN_IN_EXPIRED_NOTICE, CATALOG_REFRESH_FAILED_NOTICE, SIGN_IN_FAILED_AGAIN_NOTICE],
  },
  {
    title: 'stays silent when the user does not use the feature',
    relevant_causes: [],
    steps: [step_of('quiet run', CATALOG_REFRESH_FAILED_NOTICE, NOTICE_OUTCOME_SILENCED)],
    expected_presented: [],
  },
];

describe('notice dispatcher', () => {
  test.each(SCENARIOS)('$title', (scenario) => {
    const presented_notices: notice[] = [];
    const dispatcher = create_notice_dispatcher({
      present_notice: (notice) => {
        presented_notices.push(notice);
      },
      is_cause_relevant_to_user: (cause) => scenario.relevant_causes.includes(cause),
    });
    const runs_by_label = new Map<string, notice_run>();
    const actual_outcomes: notice_outcome[] = [];
    for (const step of scenario.steps) {
      if (step.dismiss_cause_first !== null) {
        dispatcher.dismiss_cause(step.dismiss_cause_first);
      }
      const run = runs_by_label.get(step.run_label) ?? dispatcher.begin_run();
      runs_by_label.set(step.run_label, run);
      actual_outcomes.push(run.dispatch_notice(step.notice));
    }
    expect(actual_outcomes).toEqual(scenario.steps.map((step) => step.expected_outcome));
    expect(presented_notices).toEqual(scenario.expected_presented);
  });

  test('rejects a notice that breaks the contract before anything is presented', () => {
    const strict_dispatcher = create_notice_dispatcher({
      present_notice: () => {
        throw new Error('a rejected notice must never be presented');
      },
      is_cause_relevant_to_user: () => true,
    });
    expect(() => strict_dispatcher.begin_run().dispatch_notice(EMPTY_MESSAGE_NOTICE)).toThrow(/minLength|Invalid/);
  });
});
