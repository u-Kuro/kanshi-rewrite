//! The media of one category: its hidden view, its filters, the Shown List, its sort and its pages (U15, D39).
use rusqlite::types::Value;
use rusqlite::{Connection, params_from_iter};

use super::media_filter_clause::{Conditions, SqlFragment};
use super::media_filter_context::MediaFilterContext;
use super::media_filter_facets::media_filter_condition;
use super::media_filter_shown_list::require_shown_list;
use super::media_sort_order::order_terms;
use super::media_title_search::title_test;
use crate::kernel::media_list_choices::MediaFilterRecord;
use crate::slices::catalog::{MEDIA_ENTRY_TABLE, MediaId};
use crate::slices::categories::{CategoryRecord, HiddenMediaMode};
use crate::slices::custom_dislikes::CustomDislikeRecord;
use crate::slices::recommendations::RECOMMENDATION_ENTRY_TABLE;

/// A hidden id that the catalog does not have changes nothing.
fn require_hidden_view(conditions: &mut Conditions, category: &CategoryRecord) {
    let membership = match category.hidden_media_mode {
        HiddenMediaMode::HideHidden => "NOT IN",
        HiddenMediaMode::ShowOnlyHidden => "IN",
        HiddenMediaMode::ShowAll => return,
    };
    let hidden_ids: Vec<u32> = category
        .hidden_media_ids
        .iter()
        .map(|media_id| media_id.get())
        .collect();
    conditions.require(SqlFragment {
        text: format!("e.media_id {membership} (SELECT value FROM json_each(?))"),
        parameters: vec![Value::Text(serde_json::Value::from(hidden_ids).to_string())],
    });
}

/// How many media one page shows.
pub const MEDIA_LIST_PAGE_SIZE: u32 = 48;

/// One page of a category and how many media the category shows in all.
#[derive(Debug, PartialEq, Eq)]
pub struct MediaListPage {
    pub media_ids: Vec<MediaId>,
    pub listed_count: u32,
}

#[must_use]
pub fn count_list_pages(listed_count: u32) -> u32 {
    listed_count.div_ceil(MEDIA_LIST_PAGE_SIZE)
}

fn category_condition(
    category: &CategoryRecord,
    custom_dislikes: &[CustomDislikeRecord],
    context: &MediaFilterContext,
    searched_text: &str,
) -> rusqlite::Result<SqlFragment> {
    let default_filters = MediaFilterRecord::default();
    let filters = category.media_filters.as_deref().unwrap_or(&default_filters);
    let mut conditions = Conditions::default();
    require_hidden_view(&mut conditions, category);
    if let Some(test) = title_test(searched_text) {
        conditions.require(test);
    }
    conditions.require(media_filter_condition(filters, context, true));
    require_shown_list(&mut conditions, &filters.shown_list, custom_dislikes, context)?;
    Ok(conditions.all())
}

/// One page, counted from 0, in the order of the category's sort; empty past the end. An empty searched text searches
/// nothing. The count and the page are
/// read in one transaction.
///
/// # Errors
/// The store fails, or a dislike does not turn into a filter.
pub fn select_category_page(
    connection: &mut Connection,
    category: &CategoryRecord,
    custom_dislikes: &[CustomDislikeRecord],
    context: &MediaFilterContext,
    searched_text: &str,
    page_index: u32,
) -> rusqlite::Result<MediaListPage> {
    let condition = category_condition(category, custom_dislikes, context, searched_text)?;
    let order = order_terms(category.sort_choice.unwrap_or_default());
    let first_position = u64::from(page_index) * u64::from(MEDIA_LIST_PAGE_SIZE);
    let page = format!(
        "SELECT e.media_id FROM {MEDIA_ENTRY_TABLE} AS e
            LEFT JOIN {RECOMMENDATION_ENTRY_TABLE} AS r ON r.media_id = e.media_id
            WHERE {} ORDER BY {order} LIMIT {MEDIA_LIST_PAGE_SIZE} OFFSET {first_position}",
        condition.text
    );
    let count = format!("SELECT count(*) FROM {MEDIA_ENTRY_TABLE} AS e WHERE {}", condition.text);
    let transaction = connection.transaction()?;
    let listed_count = transaction.query_row(&count, params_from_iter(&condition.parameters), |row| row.get(0))?;
    let media_ids = transaction
        .prepare(&page)?
        .query_map(params_from_iter(&condition.parameters), |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(MediaListPage {
        media_ids,
        listed_count,
    })
}
