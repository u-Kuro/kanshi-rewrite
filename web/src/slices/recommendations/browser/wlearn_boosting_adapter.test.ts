import { describe, expect, test } from 'vitest';
import type { booster_options, boosting_api, boosting_matrix, boosting_model } from '../core/xgboost_api';
import { number_at } from '../core/number_access';
import { load_boosting_api } from './wlearn_boosting_adapter';

const MISSING_VALUE = Number.NaN;
const SMALL_ROW_COUNT = 120;
const COLUMN_COUNT = 3;
const SMALL_ROUNDS = 40;
const LARGE_ROW_COUNT = 50_000;
const LARGE_COLUMN_COUNT = 40;
const LARGE_ROUNDS = 3;
const LARGE_TEST_TIMEOUT_MS = 60_000;
const FEATURE_ROW_STEP = 7;
const FEATURE_COLUMN_STEP = 3;
const FEATURE_MODULUS = 13;
const FIRST_LABEL_WEIGHT = 2;
const SQUARE_EXPONENT = 2;
const BETTER_THAN_MEAN_FACTOR = 4;
const SINGLE_ROW = 1;
const BOOSTER_OPTIONS_WITHOUT_BASE: booster_options = {
  objective: 'reg:squarederror',
  max_depth: 3,
  eta: 0.3,
  seed: 42,
  nthread: 1,
  verbosity: 0,
  device: 'cpu',
};

interface fixture_model {
  readonly booster: boosting_model;
  readonly training_matrix: boosting_matrix;
  readonly labels: Float32Array;
}

type fixture_check<checked_result> = (api: boosting_api, fixture: fixture_model) => checked_result;

function feature_at(row: number, column: number): number {
  return (row * FEATURE_ROW_STEP + column * FEATURE_COLUMN_STEP) % FEATURE_MODULUS;
}

function fixture_features(row_count: number, column_count: number): Float32Array {
  const feature_values = new Float32Array(row_count * column_count);
  for (let row = 0; row < row_count; row += 1) {
    for (let column = 0; column < column_count; column += 1) {
      feature_values[row * column_count + column] = feature_at(row, column);
    }
  }
  return feature_values;
}

function fixture_labels(label_count: number): Float32Array {
  return Float32Array.from({ length: label_count }, (_, row) => FIRST_LABEL_WEIGHT * feature_at(row, 0) + feature_at(row, 1));
}

function mean_of(values: Float32Array): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function root_mean_squared_error(values: Float32Array, expected: (position: number) => number): number {
  const squared_sum = values.reduce((sum, value, position) => sum + (value - expected(position)) ** SQUARE_EXPONENT, 0);
  return Math.sqrt(squared_sum / values.length);
}

function train_fixture_model(api: boosting_api, row_count: number, column_count: number, rounds: number): fixture_model {
  const labels = fixture_labels(row_count);
  const labelled_matrix = api.create_matrix(fixture_features(row_count, column_count), row_count, column_count, MISSING_VALUE);
  labelled_matrix.set_labels(labels);
  const booster = api.create_booster({ ...BOOSTER_OPTIONS_WITHOUT_BASE, base_score: mean_of(labels) }, labelled_matrix);
  for (let round = 0; round < rounds; round += 1) {
    booster.update(labelled_matrix, round);
  }
  return { booster, training_matrix: labelled_matrix, labels };
}

async function with_fixture_model<checked_result>(
  row_count: number,
  column_count: number,
  rounds: number,
  check: fixture_check<checked_result>,
): Promise<checked_result> {
  const api = await load_boosting_api();
  const fixture = train_fixture_model(api, row_count, column_count, rounds);
  try {
    return check(api, fixture);
  } finally {
    fixture.booster.dispose();
    fixture.training_matrix.dispose();
  }
}

function with_small_fixture<checked_result>(check: fixture_check<checked_result>): Promise<checked_result> {
  return with_fixture_model(SMALL_ROW_COUNT, COLUMN_COUNT, SMALL_ROUNDS, check);
}

function predictions_of(fixture: fixture_model): Float32Array {
  return fixture.booster.predict(fixture.training_matrix);
}

function fitted_error_ratio(fixture: fixture_model): number {
  const mean_label = mean_of(fixture.labels);
  const fitted_error = root_mean_squared_error(predictions_of(fixture), (position) => number_at(fixture.labels, position));
  return fitted_error / root_mean_squared_error(fixture.labels, () => mean_label);
}

describe('the wlearn boosting adapter', () => {
  test('predicts the training labels far better than their mean after the rounds', async () => {
    expect(await with_small_fixture((_, fixture) => fitted_error_ratio(fixture))).toBeLessThan(1 / BETTER_THAN_MEAN_FACTOR);
  });

  test('gives identical predictions on two runs with the same seed', async () => {
    const run_predictions = (): Promise<number[]> => with_small_fixture((_, fixture) => Array.from(predictions_of(fixture)));
    expect(await run_predictions()).toEqual(await run_predictions());
  });

  test('predicts a finite value for a row whose cells are all the missing value', async () => {
    await with_small_fixture((api, fixture) => {
      const empty_matrix = api.create_matrix(new Float32Array(COLUMN_COUNT).fill(MISSING_VALUE), SINGLE_ROW, COLUMN_COUNT, MISSING_VALUE);
      try {
        const empty_predictions = fixture.booster.predict(empty_matrix);
        expect(empty_predictions).toHaveLength(SINGLE_ROW);
        expect(Number.isFinite(number_at(empty_predictions, 0))).toBe(true);
      } finally {
        empty_matrix.dispose();
      }
    });
  });

  test('saves a JSON model with a learner section', async () => {
    const saved_model: unknown = JSON.parse(await with_small_fixture((_, fixture) => fixture.booster.save_model_json()));
    expect(saved_model).toHaveProperty('learner');
  });

  test('refuses a matrix that another api created', async () => {
    const api = await load_boosting_api();
    const foreign_matrix: boosting_matrix = { set_labels: () => undefined, dispose: () => undefined };
    expect(() => api.create_booster(BOOSTER_OPTIONS_WITHOUT_BASE, foreign_matrix)).toThrow(TypeError);
  });

  test('throws on a prediction after the booster is disposed', async () => {
    const fixture = train_fixture_model(await load_boosting_api(), SMALL_ROW_COUNT, COLUMN_COUNT, 1);
    fixture.booster.dispose();
    try {
      expect(() => predictions_of(fixture)).toThrow(/already disposed/);
    } finally {
      fixture.training_matrix.dispose();
    }
  });

  test('trains and predicts on a large matrix', { timeout: LARGE_TEST_TIMEOUT_MS }, async () => {
    const large_predictions = await with_fixture_model(LARGE_ROW_COUNT, LARGE_COLUMN_COUNT, LARGE_ROUNDS, (_, fixture) => predictions_of(fixture));
    expect(large_predictions).toHaveLength(LARGE_ROW_COUNT);
    expect(large_predictions.every(Number.isFinite)).toBe(true);
  });
});
