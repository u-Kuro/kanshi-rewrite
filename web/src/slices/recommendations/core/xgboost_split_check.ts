import * as valibot from 'valibot';
import type { boosting_model } from './xgboost_api';
import { NO_CHILD_INDEX } from './xgboost_constants';

const tree_schema = valibot.object({ left_children: valibot.array(valibot.number()) });
const model_schema = valibot.object({
  learner: valibot.object({ gradient_booster: valibot.object({ model: valibot.object({ trees: valibot.array(tree_schema) }) }) }),
});

/** True when the model has trees and no tree splits anywhere, so it can only predict one value. A model that cannot be read is not one (old code: hasNoSplit). */
export function has_no_split(booster: boosting_model): boolean {
  try {
    const parsed_model = valibot.safeParse(model_schema, JSON.parse(booster.save_model_json()));
    if (!parsed_model.success) {
      return false;
    }
    const { trees } = parsed_model.output.learner.gradient_booster.model;
    return trees.length > 0 && trees.every((tree) => tree.left_children.every((child_index) => child_index === NO_CHILD_INDEX));
  } catch {
    return false;
  }
}
