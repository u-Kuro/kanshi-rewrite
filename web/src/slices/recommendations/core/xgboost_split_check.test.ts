import { describe, expect, it } from 'vitest';
import { NO_CHILD_INDEX } from './xgboost_constants';
import { has_no_split } from './xgboost_split_check';
import { create_fake_boosting, create_idle_booster, FAKE_EVENTS, model_json_of } from './xgboost_test_support';

const SPLIT_CHILD_INDEX = 1;
const LEAF_TREE: readonly number[] = [NO_CHILD_INDEX];
const SPLITTING_TREE: readonly number[] = [SPLIT_CHILD_INDEX, NO_CHILD_INDEX, NO_CHILD_INDEX];

interface tree_case {
  readonly name: string;
  readonly trees: readonly (readonly number[])[];
  readonly no_split: boolean;
}

const TREE_CASES: readonly tree_case[] = [
  { name: 'one tree that is a single leaf', trees: [LEAF_TREE], no_split: true },
  { name: 'several trees that are all single leaves', trees: [LEAF_TREE, LEAF_TREE], no_split: true },
  { name: 'one tree that splits', trees: [SPLITTING_TREE], no_split: false },
  { name: 'a splitting tree among leaves', trees: [LEAF_TREE, SPLITTING_TREE], no_split: false },
  { name: 'no trees at all', trees: [], no_split: false },
];

const UNREADABLE_MODELS: readonly { readonly name: string; readonly model_json: string }[] = [
  { name: 'text that is not JSON', model_json: 'not json' },
  { name: 'JSON without a learner', model_json: '{}' },
  { name: 'a tree without left_children', model_json: '{"learner":{"gradient_booster":{"model":{"trees":[{}]}}}}' },
  { name: 'a left_children entry that is not a number', model_json: '{"learner":{"gradient_booster":{"model":{"trees":[{"left_children":["x"]}]}}}}' },
];

function has_no_split_for(model_json: string): boolean {
  return has_no_split(create_idle_booster(create_fake_boosting(null, model_json)));
}

describe('has_no_split', () => {
  it.each(TREE_CASES)('is $no_split for $name', ({ trees, no_split }) => {
    expect(has_no_split_for(model_json_of(trees))).toBe(no_split);
  });

  it.each(UNREADABLE_MODELS)('is false for $name', ({ model_json }) => {
    expect(has_no_split_for(model_json)).toBe(false);
  });

  it('is false when the model cannot be saved', () => {
    const fake = create_fake_boosting({ event: FAKE_EVENTS.save_model_json, detail: 0 }, model_json_of([LEAF_TREE]));
    expect(has_no_split(create_idle_booster(fake))).toBe(false);
  });
});
