//! What the model produced for each media.
#![cfg_attr(
    not(test),
    expect(dead_code, reason = "used by the rest of the recommender port (P9g1e on)")
)]
mod adjusted_score;
mod affinity_base;
mod affinity_formulas;
mod affinity_kind;
mod affinity_ranking;
#[cfg(test)]
mod affinity_ranking_tests;
mod affinity_view;
#[cfg(test)]
mod affinity_view_tests;
mod base_sources;
mod booster_prediction;
mod booster_split_check;
mod booster_training;
#[cfg(test)]
mod booster_training_tests;
mod build_recommendations;
#[cfg(test)]
mod build_recommendations_test_support;
#[cfg(test)]
mod build_recommendations_tests;
mod decimal_season_year;
mod encoder_contents;
#[cfg(test)]
mod encoder_contents_tests;
mod encoder_items;
#[cfg(test)]
mod encoder_items_tests;
mod encoder_layout;
#[cfg(test)]
mod encoder_layout_tests;
mod encoder_row;
#[cfg(test)]
mod encoder_row_tests;
#[cfg(test)]
mod encoder_statistics_tests;
#[cfg(test)]
mod encoder_test_support;
mod feature_encoder;
#[cfg(test)]
mod feature_encoder_tests;
mod feature_media;
#[cfg(test)]
mod feature_media_test_support;
mod feature_row;
#[cfg(test)]
mod feature_row_tests;
mod general_fallback;
#[cfg(test)]
mod general_fallback_tests;
mod item_values;
mod list_evidence;
mod math;
mod name_order;
mod number_groups;
mod number_range_labels;
mod pair_entries;
mod pool_statistics;
mod predict_pool;
#[cfg(test)]
mod predict_pool_tests;
mod recommendation_build;
mod recommendation_record;
mod recommendation_store;
#[cfg(test)]
mod recommendation_store_tests;
mod recommendation_tables;
mod run_recommendations;
mod run_recommendations_tests;
mod score_modes;
#[cfg(test)]
mod scoring_tests;
mod smoothed_picks;
mod stored_feature_media;
mod title_items;
#[cfg(test)]
mod title_items_tests;
mod train_and_check;
#[cfg(test)]
mod train_and_check_tests;
mod training_matrix;
#[cfg(test)]
mod training_matrix_tests;
mod training_rows;
#[cfg(test)]
mod training_rows_tests;
mod value_contribution;
mod work_observer;
#[cfg(test)]
mod work_observer_test_support;

pub use affinity_kind::AffinityKind;
pub use affinity_view::{AffinityBar, BarStanding, GroupBars, read_group_bars, read_title_bars};
pub use build_recommendations::{BuildError, BuildStage};
pub use general_fallback::GeneralStage;
pub use pool_statistics::PoolWorkStage;
pub use recommendation_tables::{RECOMMENDATION_ENTRY_TABLE, create_recommendation_tables};
pub use run_recommendations::{RunError, RunObserver, RunReport, RunStage, run_recommendations};
