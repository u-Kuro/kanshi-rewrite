//! Which column or subquery each filter reads, as `media_filter_facets.ts` does for the web.
//! The condition reads one `media_entry` row under the alias `e`.
use super::media_filter_clause::set_test;
use super::media_filter_clause::{Conditions, SqlFragment};
use super::media_filter_constants::{UNSCORED_USER_SCORE, USER_STATUS_NOT_ON_LIST};
use super::media_filter_context::MediaFilterContext;
use super::media_filter_relations::{anime_adapted_flag, next_sequel_flag, unseen_prequel_flag, unseen_progress_flag};
use super::media_filter_relative_season::relative_season_values;
use super::media_title_search::title_test;
use crate::kernel::anilist_enums::MediaType;
use crate::kernel::media_list_choices::{MediaFilterRecord, SetAction, SetCondition, SetMode};
use crate::slices::catalog::{MEDIA_ENTRY_DETAILS_TABLE, MEDIA_GENRE_TABLE, MEDIA_STUDIO_TABLE, MEDIA_TAG_TABLE};
use crate::slices::recommendations::RECOMMENDATION_ENTRY_TABLE;
use crate::slices::user_list::USER_LIST_ENTRY_TABLE;

fn own_column(column: &str) -> SqlFragment {
    SqlFragment::plain(format!("SELECT e.{column}"))
}

/// `column` of every row the media has in `table`.
fn listed(table: &str, column: &str) -> SqlFragment {
    SqlFragment::plain(format!("SELECT {column} FROM {table} WHERE media_id = e.media_id"))
}

fn studios_listed(is_main: bool) -> SqlFragment {
    let mut studios = listed(MEDIA_STUDIO_TABLE, "name");
    studios.text.push_str(" AND is_main = ");
    studios.text.push_str(if is_main { "1" } else { "0" });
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

/// The one value a table holds for the media, as a subquery; NULL when it holds no row.
fn single_value(table: &str, column: &str) -> String {
    format!("({})", listed(table, column).text)
}

fn details_value(column: &str) -> String {
    single_value(MEDIA_ENTRY_DETAILS_TABLE, column)
}

/// The title, set, number and switch filters as one condition. The Shown List is not part of it: it reads the custom
/// dislikes.
/// The set facets named by Match Any Filter pool their include values: one hit in any is enough.
fn require_set_facets<'filters>(
    conditions: &mut Conditions,
    match_any_filter: &SetCondition,
    facets: impl IntoIterator<Item = (&'filters str, &'filters SetCondition, SqlFragment)>,
) {
    let mut pooled_tests = Vec::new();
    for (field_name, condition, entry_values) in facets {
        let is_pooled = condition.action == SetAction::Include
            && !condition.values.is_empty()
            && match_any_filter.values.iter().any(|named| named.as_str() == field_name);
        if is_pooled {
            let mut any_of = condition.clone();
            any_of.mode = SetMode::Any;
            pooled_tests.extend(set_test(&any_of, entry_values));
        } else {
            conditions.require_set(condition, entry_values);
        }
    }
    conditions.require_any(pooled_tests);
}

/// Episodes, chapters, volumes and duration each exist on one media type only.
fn require_one_type_numbers(conditions: &mut Conditions, filters: &MediaFilterRecord, skips_other_type_numbers: bool) {
    for (condition, number, never_on) in [
        (&filters.episodes, "e.episodes".to_owned(), MediaType::Manga),
        (&filters.chapters, "e.chapters".to_owned(), MediaType::Anime),
        (&filters.volumes, "e.volumes".to_owned(), MediaType::Anime),
        (&filters.duration, details_value("duration"), MediaType::Manga),
    ] {
        if skips_other_type_numbers {
            conditions.require_number_unless(condition, &number, never_on);
        } else {
            conditions.require_number(condition, &number);
        }
    }
}

/// `skips_other_type_numbers` lets a media pass a number its type cannot have. Only the media filters ask for it, so a
/// choice made for the other type hides nothing. A dislike marks what passes, so it needs a real number.
#[must_use]
pub fn media_filter_condition(
    filters: &MediaFilterRecord,
    context: &MediaFilterContext,
    skips_other_type_numbers: bool,
) -> SqlFragment {
    // Every field is named, so that a new filter cannot be left out without a compile error.
    let MediaFilterRecord {
        title,
        shown_list: _,
        match_any_filter,
        media_type,
        format,
        release_status,
        country_of_origin,
        season,
        relative_seasons,
        source,
        genres,
        tags,
        main_studios,
        credited_studios,
        user_status,
        episodes: _,
        chapters: _,
        volumes: _,
        duration: _,
        score,
        adjusted_score,
        weighted_score,
        popularity,
        trending,
        favourites,
        season_year,
        start_year,
        end_year,
        genre_count,
        tag_count,
        user_score,
        licensed,
        has_trailer,
        unseen_prequel,
        next_sequel,
        anime_adapted,
        unseen_progress,
    } = filters;
    let mut conditions = Conditions::default();
    require_set_facets(
        &mut conditions,
        match_any_filter,
        [
            ("type", media_type, own_column("media_type")),
            ("format", format, own_column("format")),
            ("release_status", release_status, own_column("release_status")),
            ("country_of_origin", country_of_origin, own_column("country_of_origin")),
            ("season", season, own_column("season")),
            ("source", source, own_column("source")),
            ("genres", genres, listed(MEDIA_GENRE_TABLE, "genre")),
            ("tags", tags, listed(MEDIA_TAG_TABLE, "name")),
            ("main_studios", main_studios, studios_listed(true)),
            ("credited_studios", credited_studios, studios_listed(false)),
            (
                "relative_seasons",
                relative_seasons,
                relative_season_values(context.reference_season_index),
            ),
            ("user_status", user_status, user_status_value()),
        ],
    );
    let scored = format!("nullif(score, {UNSCORED_USER_SCORE})");
    require_one_type_numbers(&mut conditions, filters, skips_other_type_numbers);
    for (condition, number) in [
        (score, single_value(RECOMMENDATION_ENTRY_TABLE, "predicted_score")),
        (
            adjusted_score,
            single_value(RECOMMENDATION_ENTRY_TABLE, "adjusted_score"),
        ),
        (weighted_score, "e.weighted_score".to_owned()),
        (popularity, "e.popularity".to_owned()),
        (trending, "e.trending".to_owned()),
        (favourites, "e.favourites".to_owned()),
        (season_year, "e.season_year".to_owned()),
        (start_year, "e.start_year".to_owned()),
        (end_year, "e.end_year".to_owned()),
        (genre_count, row_count(MEDIA_GENRE_TABLE)),
        (tag_count, row_count(MEDIA_TAG_TABLE)),
        (user_score, single_value(USER_LIST_ENTRY_TABLE, &scored)),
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
