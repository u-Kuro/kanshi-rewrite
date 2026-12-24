//! Which column or subquery each filter reads, as `media_filter_facets.ts` does for the web.
//! The condition reads one `media_entry` row under the alias `e`.
use super::media_filter_clause::{Conditions, SqlFragment, number_test};
use super::media_filter_constants::{UNSCORED_USER_SCORE, USER_STATUS_NOT_ON_LIST};
use super::media_filter_context::MediaFilterContext;
use super::media_filter_relations::{anime_adapted_flag, next_sequel_flag, unseen_prequel_flag, unseen_progress_flag};
use super::media_filter_relative_season::relative_season_values;
use super::media_title_search::title_test;
use crate::kernel::media_list_choices::{MediaFilterRecord, NumberCondition, StudioRole};
use crate::slices::catalog::{
    MEDIA_ENTRY_DETAILS_TABLE, MEDIA_GENRE_TABLE, MEDIA_RELATION_TABLE, MEDIA_STUDIO_TABLE, MEDIA_TAG_TABLE,
};
use crate::slices::user_list::USER_LIST_ENTRY_TABLE;

fn own_column(column: &str) -> SqlFragment {
    SqlFragment::plain(format!("SELECT e.{column}"))
}

/// `column` of every row the media has in `table`.
fn listed(table: &str, column: &str) -> SqlFragment {
    SqlFragment::plain(format!("SELECT {column} FROM {table} WHERE media_id = e.media_id"))
}

/// A tag condition reads only the tags that pass the tag rank range (`work/design/filters.md` rule 5).
fn qualifying_tags(column: &str, tag_rank: &NumberCondition) -> SqlFragment {
    let mut tags = listed(MEDIA_TAG_TABLE, column);
    if let Some(ranked) = number_test(tag_rank, "rank") {
        tags.text = format!("{} AND {}", tags.text, ranked.text);
        tags.parameters = ranked.parameters;
    }
    tags
}

fn studios_of_role(role: StudioRole) -> SqlFragment {
    let mut studios = listed(MEDIA_STUDIO_TABLE, "name");
    if role == StudioRole::MainOnly {
        studios.text.push_str(" AND is_main = 1");
    }
    studios
}

fn user_status_value() -> SqlFragment {
    let listed_status = listed(USER_LIST_ENTRY_TABLE, "list_status").text;
    SqlFragment::plain(format!(
        "SELECT coalesce(({listed_status}), '{USER_STATUS_NOT_ON_LIST}')"
    ))
}

fn row_count(table: &str) -> String {
    format!("({})", listed(table, "count(*)").text)
}

fn details_value(column: &str) -> String {
    format!("({})", listed(MEDIA_ENTRY_DETAILS_TABLE, column).text)
}

/// The title, set, number and switch filters as one condition. The Shown List is not part of it: it reads the custom
/// dislikes.
#[must_use]
pub fn media_filter_condition(filters: &MediaFilterRecord, context: &MediaFilterContext) -> SqlFragment {
    // Every field is named, so that a new filter cannot be left out without a compile error.
    let MediaFilterRecord {
        title,
        shown_list: _,
        media_type,
        format,
        release_status,
        country_of_origin,
        season,
        relative_seasons,
        source,
        genres,
        tags,
        tag_categories,
        studios,
        studio_role,
        relation_types,
        user_status,
        episodes,
        chapters,
        volumes,
        duration,
        weighted_score,
        popularity,
        trending,
        favourites,
        season_year,
        start_year,
        end_year,
        genre_count,
        tag_count,
        relation_count,
        tag_rank,
        user_score,
        licensed,
        has_trailer,
        unseen_prequel,
        next_sequel,
        anime_adapted,
        unseen_progress,
    } = filters;
    let mut conditions = Conditions::default();
    for (condition, entry_values) in [
        (media_type, own_column("media_type")),
        (format, own_column("format")),
        (release_status, own_column("release_status")),
        (country_of_origin, own_column("country_of_origin")),
        (season, own_column("season")),
        (source, own_column("source")),
        (genres, listed(MEDIA_GENRE_TABLE, "genre")),
        (tags, qualifying_tags("name", tag_rank)),
        (tag_categories, qualifying_tags("category", tag_rank)),
        (studios, studios_of_role(*studio_role)),
        (relation_types, listed(MEDIA_RELATION_TABLE, "relation_type")),
        (relative_seasons, relative_season_values(context.reference_season_index)),
        (user_status, user_status_value()),
    ] {
        conditions.require_set(condition, entry_values);
    }
    let scored = format!("nullif(score, {UNSCORED_USER_SCORE})");
    for (condition, number) in [
        (episodes, "e.episodes".to_owned()),
        (chapters, "e.chapters".to_owned()),
        (volumes, "e.volumes".to_owned()),
        (duration, details_value("duration")),
        (weighted_score, "e.weighted_score".to_owned()),
        (popularity, "e.popularity".to_owned()),
        (trending, "e.trending".to_owned()),
        (favourites, "e.favourites".to_owned()),
        (season_year, "e.season_year".to_owned()),
        (start_year, "e.start_year".to_owned()),
        (end_year, "e.end_year".to_owned()),
        (genre_count, row_count(MEDIA_GENRE_TABLE)),
        (tag_count, row_count(MEDIA_TAG_TABLE)),
        (relation_count, row_count(MEDIA_RELATION_TABLE)),
        (user_score, format!("({})", listed(USER_LIST_ENTRY_TABLE, &scored).text)),
    ] {
        conditions.require_number(condition, &number);
    }
    if let Some(test) = title_test(&title.needle) {
        conditions.require(test);
    }
    conditions.require_switch(licensed, || SqlFragment::plain("e.is_licensed"));
    conditions.require_switch(has_trailer, || {
        SqlFragment::plain(details_value("trailer_id IS NOT NULL"))
    });
    conditions.require_switch(unseen_prequel, unseen_prequel_flag);
    conditions.require_switch(next_sequel, next_sequel_flag);
    conditions.require_switch(anime_adapted, anime_adapted_flag);
    conditions.require_switch(unseen_progress, || unseen_progress_flag(&context.released_episodes));
    conditions.all()
}
