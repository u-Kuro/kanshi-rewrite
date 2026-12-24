import { expect } from 'vitest';
import { number_at } from './number_access';
import type { boosting_api, boosting_matrix, boosting_model, booster_options } from './xgboost_api';
import { MISSING_VALUE } from './xgboost_constants';
import type { matrix_arguments } from './xgboost_api';

/** The calls a fake boosting library records; every text is named once because source-rules allows a text only once in the sources. */
export const FAKE_EVENTS = {
  create_matrix: 'fake_create_matrix',
  set_labels: 'fake_set_labels',
  create_booster: 'fake_create_booster',
  update: 'fake_update',
  predict: 'fake_predict',
  save_model_json: 'fake_save_model_json',
  dispose_matrix: 'fake_dispose_matrix',
  dispose_booster: 'fake_dispose_booster',
} as const;

export type fake_event_name = (typeof FAKE_EVENTS)[keyof typeof FAKE_EVENTS];

/** One recorded call: the detail is the row count, the round index or the label count, and 0 when the call has none. */
export interface fake_event {
  readonly event: fake_event_name;
  readonly detail: number;
}

type event_recorder = (event: fake_event_name, detail: number) => void;

const FAKE_FAILURE_MESSAGE = 'The fake boosting library was told to fail.';
const FOREIGN_MATRIX_MESSAGE = 'The fake booster was given a matrix of another library.';
const FAKE_MODEL_JSON = '{"fake":0}';

/** The error a fake call throws when it matches the failure given to create_fake_boosting. */
export const FAKE_FAILURE = new Error(FAKE_FAILURE_MESSAGE);

export class fake_matrix implements boosting_matrix {
  labels: Float32Array = new Float32Array(0);
  readonly feature_values: Float32Array;
  readonly row_count: number;
  readonly column_count: number;
  readonly missing_value: number;
  private readonly record: event_recorder;

  constructor(record: event_recorder, ...[feature_values, row_count, column_count, missing_value]: matrix_arguments) {
    this.feature_values = feature_values;
    this.row_count = row_count;
    this.column_count = column_count;
    this.missing_value = missing_value;
    this.record = record;
  }

  set_labels(labels: Float32Array): void {
    this.record(FAKE_EVENTS.set_labels, labels.length);
    this.labels = labels;
  }

  dispose(): void {
    this.record(FAKE_EVENTS.dispose_matrix, this.row_count);
  }
}

/** A booster whose prediction for a row is the value in the first column of that row. */
export class fake_model implements boosting_model {
  private readonly model_json: string;
  private readonly record: event_recorder;

  constructor(model_json: string, record: event_recorder) {
    this.model_json = model_json;
    this.record = record;
  }

  update(_unused: boosting_matrix, round_index: number): void {
    this.record(FAKE_EVENTS.update, round_index);
  }

  predict(prediction_matrix: boosting_matrix): Float32Array {
    if (!(prediction_matrix instanceof fake_matrix)) {
      throw new Error(FOREIGN_MATRIX_MESSAGE);
    }
    this.record(FAKE_EVENTS.predict, prediction_matrix.row_count);
    return Float32Array.from({ length: prediction_matrix.row_count }, (_unused, row) =>
      number_at(prediction_matrix.feature_values, row * prediction_matrix.column_count),
    );
  }

  save_model_json(): string {
    this.record(FAKE_EVENTS.save_model_json, 0);
    return this.model_json;
  }

  dispose(): void {
    this.record(FAKE_EVENTS.dispose_booster, 0);
  }
}

export interface fake_boosting {
  readonly api: boosting_api;
  readonly events: fake_event[];
  readonly matrices: fake_matrix[];
  readonly models: fake_model[];
  /** The options given to every create_booster call. */
  readonly booster_params: booster_options[];
  readonly reset_records: () => void;
}

/** A fake boosting library that records every call. A call equal to the given failure is recorded and then throws FAKE_FAILURE. */
export function create_fake_boosting(failure: fake_event | null = null, model_json: string = FAKE_MODEL_JSON): fake_boosting {
  const events: fake_event[] = [];
  const matrices: fake_matrix[] = [];
  const models: fake_model[] = [];
  const booster_params: booster_options[] = [];
  const record: event_recorder = (event, detail) => {
    events.push({ event, detail });
    if (failure !== null && failure.event === event && failure.detail === detail) {
      throw FAKE_FAILURE;
    }
  };
  const api: boosting_api = {
    create_matrix: (feature_values, row_count, column_count, missing_value) => {
      record(FAKE_EVENTS.create_matrix, row_count);
      const matrix = new fake_matrix(record, feature_values, row_count, column_count, missing_value);
      matrices.push(matrix);
      return matrix;
    },
    create_booster: (options) => {
      record(FAKE_EVENTS.create_booster, 0);
      booster_params.push(options);
      const model = new fake_model(model_json, record);
      models.push(model);
      return model;
    },
  };
  const reset_records = (): void => {
    events.splice(0);
    matrices.splice(0);
    models.splice(0);
    booster_params.splice(0);
  };
  return { api, events, matrices, models, booster_params, reset_records };
}

/** A booster over an empty matrix, with the records cleared, for tests of what happens after training. */
export function create_idle_booster(fake: fake_boosting): boosting_model {
  const booster = fake.api.create_booster({}, fake.api.create_matrix(new Float32Array(0), 0, 0, MISSING_VALUE));
  fake.reset_records();
  return booster;
}

export function event_names_of(events: readonly fake_event[]): readonly fake_event_name[] {
  return events.map((recorded) => recorded.event);
}

/** A fake boosting library that fails when it makes the given call. */
export function create_boosting_failing_at(event: fake_event_name, detail: number): fake_boosting {
  return create_fake_boosting({ event, detail });
}

/** Asserts the names of the calls the fake recorded, in order. */
export function expect_recorded_events(fake: fake_boosting, expected_names: readonly fake_event_name[]): void {
  expect(event_names_of(fake.events)).toEqual(expected_names);
}

export function model_json_of(trees: readonly (readonly number[])[]): string {
  return JSON.stringify({ learner: { gradient_booster: { model: { trees: trees.map((left_children) => ({ left_children })) } } } });
}
