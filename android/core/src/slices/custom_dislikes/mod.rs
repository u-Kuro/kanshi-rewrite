//! The user's own dislikes: one per field, each with a strength and a condition.
mod custom_dislike_field;
mod custom_dislike_record;
mod custom_dislike_store;
mod custom_dislike_tables;

#[cfg(test)]
mod custom_dislike_store_tests;

pub use custom_dislike_field::{ConditionKind, CustomDislikeField};
pub use custom_dislike_record::{CustomDislikeRecord, DislikeCondition, DislikeStrength};
pub use custom_dislike_store::{
    read_custom_dislikes, remove_custom_dislike, replace_custom_dislikes, save_custom_dislike,
};
pub use custom_dislike_tables::create_custom_dislike_tables;
