import { describe, expect, it } from 'vitest';
import { collect_list_evidence, type list_evidence, type list_evidence_layout } from './list_evidence';
import { LIKED_SCORE_SHARE } from './list_evidence_constants';

const POOL_SIZE = 4;
const FIRST_MEDIA_ID = 4410;
const MISSING_MEDIA_ID = 9917;
const SCORE_MAXIMUM = 7.5;
const LIKED_SCORE = LIKED_SCORE_SHARE * SCORE_MAXIMUM;
const NOT_FITTED_SCORE = Number.NaN;
const FIRST_ROW = 0;
const SECOND_ROW = 1;
const THIRD_ROW = SECOND_ROW + 1;
const FOURTH_ROW = THIRD_ROW + 1;

function media_id_of_row(row: number): number {
  return FIRST_MEDIA_ID + row;
}

function ids_of_rows(rows: readonly number[]): number[] {
  return rows.map(media_id_of_row);
}

/** A pool of four titles of one media group that all sit in the same popularity bin. */
function pool_layout(): list_evidence_layout {
  const rows = Array.from({ length: POOL_SIZE }, (_, row) => row);
  return {
    size: POOL_SIZE,
    row_of_media_id: new Map(rows.map((row): [number, number] => [media_id_of_row(row), row])),
    media_rows: [rows],
    bin_of_row: new Int32Array(POOL_SIZE),
  };
}

function evidence_of(listed_media_ids: readonly number[], scores: readonly number[]): list_evidence {
  return collect_list_evidence(pool_layout(), listed_media_ids, Float64Array.from(scores), SCORE_MAXIMUM);
}

function expect_flags(flags: Uint8Array, expected_flags: readonly number[]): void {
  expect(Array.from(flags)).toEqual(expected_flags);
}

function expect_even_share(shares: Float64Array, expected_share: number): void {
  expect(Array.from(shares)).toEqual(new Array<number>(POOL_SIZE).fill(expected_share));
}

interface flag_scenario {
  readonly scenario_title: string;
  readonly listed_media_ids: readonly number[];
  readonly scores: readonly number[];
  readonly picked: readonly number[];
  readonly fitted: readonly number[];
  readonly high: readonly number[];
}

const FLAG_SCENARIOS: readonly flag_scenario[] = [
  {
    scenario_title: 'marks the listed titles of the pool as picked and leaves the others',
    listed_media_ids: ids_of_rows([THIRD_ROW, FIRST_ROW]),
    scores: [SCORE_MAXIMUM, SCORE_MAXIMUM],
    picked: [1, 0, 1, 0],
    fitted: [1, 0, 1, 0],
    high: [1, 0, 1, 0],
  },
  {
    scenario_title: 'counts a title with no fitted score as picked but neither fitted nor liked',
    listed_media_ids: ids_of_rows([SECOND_ROW, FOURTH_ROW]),
    scores: [NOT_FITTED_SCORE, SCORE_MAXIMUM],
    picked: [0, 1, 0, 1],
    fitted: [0, 0, 0, 1],
    high: [0, 0, 0, 1],
  },
  {
    scenario_title: 'likes a title from exactly the liked share of the score maximum and not below it',
    listed_media_ids: ids_of_rows([FIRST_ROW, SECOND_ROW]),
    scores: [LIKED_SCORE, LIKED_SCORE - 1],
    picked: [1, 1, 0, 0],
    fitted: [1, 1, 0, 0],
    high: [1, 0, 0, 0],
  },
  {
    scenario_title: 'skips a listed title that is not in the pool',
    listed_media_ids: [MISSING_MEDIA_ID, media_id_of_row(THIRD_ROW)],
    scores: [SCORE_MAXIMUM, LIKED_SCORE - 1],
    picked: [0, 0, 1, 0],
    fitted: [0, 0, 1, 0],
    high: [0, 0, 0, 0],
  },
];

describe('collect_list_evidence flags', () => {
  it.each(FLAG_SCENARIOS)('$scenario_title', (scenario) => {
    const evidence = evidence_of(scenario.listed_media_ids, scenario.scores);
    expect_flags(evidence.picked, scenario.picked);
    expect_flags(evidence.fitted, scenario.fitted);
    expect_flags(evidence.high, scenario.high);
  });
});

describe('collect_list_evidence expected pick share', () => {
  it('expects every row to be picked at the share of the pool that the list picked', () => {
    const evidence = evidence_of(ids_of_rows([SECOND_ROW]), [SCORE_MAXIMUM]);
    expect_even_share(evidence.expected_pick_share, 1 / POOL_SIZE);
  });

  it('expects every row of a fully picked pool to be picked', () => {
    const every_row = [FIRST_ROW, SECOND_ROW, THIRD_ROW, FOURTH_ROW];
    const evidence = evidence_of(ids_of_rows(every_row), every_row.map(() => SCORE_MAXIMUM));
    expect_even_share(evidence.expected_pick_share, 1);
  });

  it('expects nothing of an empty list', () => {
    expect_even_share(evidence_of([], []).expected_pick_share, 0);
  });
});
