//! Finds a model that cannot tell rows apart, as `xgboost_split_check.ts`.
use hessboost::prelude::BoostedModel;
use hessboost::tree::Node;

/// True when there are trees and none splits, so the model can only predict one value.
#[must_use]
pub fn has_no_split(model: &BoostedModel) -> bool {
    let trees = model.trees();
    !trees.is_empty() && trees.iter().all(|tree| tree.nodes().iter().all(Node::is_leaf))
}
