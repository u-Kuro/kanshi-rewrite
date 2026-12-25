//! The media list: which stored media the chosen filters let through.
mod entry_refresh_fetch;
mod entry_refresh_write;
mod media_card;
mod media_details;
mod media_filter_clause;
mod media_filter_constants;
mod media_filter_context;
mod media_filter_facets;
mod media_filter_relations;
mod media_filter_relative_season;
mod media_filter_shown_list;
mod media_list_query;
mod media_sort_order;
mod media_title_search;

#[cfg(test)]
mod entry_refresh_fetch_tests;
#[cfg(test)]
mod entry_refresh_write_tests;
#[cfg(test)]
mod media_filter_engine_facets_tests;
#[cfg(test)]
mod media_filter_engine_tests;
#[cfg(test)]
mod media_filter_hidden_tests;
#[cfg(test)]
mod media_filter_relations_tests;
#[cfg(test)]
mod media_filter_shown_list_tests;
#[cfg(test)]
mod media_filter_test_support;
#[cfg(test)]
mod media_filter_user_facets_tests;
#[cfg(test)]
mod media_sort_tests;
#[cfg(test)]
mod media_title_search_tests;

pub use entry_refresh_fetch::{EntryRefreshFailure, RefreshedEntries, entry_refresh_query, fetch_entry_refresh};
pub use entry_refresh_write::write_entry_refresh;
pub use media_card::{MediaCard, read_media_cards};
pub use media_details::{MediaDetails, MediaDetailsTag, read_media_details};
pub use media_filter_clause::SqlFragment;
pub use media_filter_context::{MediaFilterContext, RelationAiringRow};
pub use media_filter_facets::media_filter_condition;
pub use media_filter_relative_season::reference_season_index;
pub use media_list_query::{MEDIA_LIST_PAGE_SIZE, MediaListPage, count_list_pages, select_category_page};
pub use media_title_search::register_title_search;
