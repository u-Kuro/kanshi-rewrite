//! The sort chains of `media_sort_chains.ts` as an `ORDER BY`. A number that is unknown sorts last in both
//! directions (D147). The query reads the media as `e` and its model result as `r`.
use super::media_filter_constants::UNSCORED_USER_SCORE;
use super::media_filter_relative_season::{MONTHS_PER_SEASON, season_case};
use crate::kernel::media_list_choices::{MediaSortChoice, SortDirection, SortKey};
use crate::slices::user_list::USER_LIST_ENTRY_TABLE;

/// The numbers a media is sorted by.
#[derive(Clone, Copy)]
enum SortValue {
    MediaId,
    AdjustedScore,
    Score,
    WeightedScore,
    UserScore,
    Popularity,
    Trending,
    Favourites,
    StartTime,
    UpdatedTime,
}

/// The start as a day number, from as much of the date as is known; `NULL` without any year. A missing month is
/// the first month of the season, else January. A day past the end of its month rolls on.
fn start_time() -> String {
    let year = "coalesce(e.start_year, e.season_year)";
    let season_month = season_case(|position| position * u32::from(MONTHS_PER_SEASON) + 1);
    let month = format!("coalesce(e.start_month, {season_month}, 1)");
    let day = "CASE WHEN e.start_month IS NULL THEN 1 ELSE coalesce(e.start_day, 1) END";
    format!("CASE WHEN {year} IS NOT NULL THEN julianday(printf('%04d-%02d-01', {year}, {month})) + {day} - 1 END")
}

impl SortValue {
    fn expression(self) -> String {
        match self {
            Self::MediaId => "e.media_id".to_owned(),
            Self::AdjustedScore => "r.adjusted_score".to_owned(),
            Self::Score => "r.predicted_score".to_owned(),
            Self::WeightedScore => "e.weighted_score".to_owned(),
            Self::UserScore => format!(
                "(SELECT nullif(score, {UNSCORED_USER_SCORE}) FROM {USER_LIST_ENTRY_TABLE} WHERE media_id = e.media_id)"
            ),
            Self::Popularity => "e.popularity".to_owned(),
            Self::Trending => "e.trending".to_owned(),
            Self::Favourites => "e.favourites".to_owned(),
            Self::StartTime => start_time(),
            Self::UpdatedTime => "nullif(e.updated_at, 0)".to_owned(),
        }
    }
}

/// The first number that differs decides. Nothing records when a media was added, and the media id is unique, so
/// the date added chain is the id alone.
fn chain(sort_key: SortKey) -> &'static [SortValue] {
    use SortValue::{
        AdjustedScore, Favourites, MediaId, Popularity, Score, StartTime, Trending, UpdatedTime, UserScore,
        WeightedScore,
    };
    match sort_key {
        SortKey::AdjustedScore => &[AdjustedScore, UserScore, Score, Trending],
        SortKey::Score => &[Score, UserScore, Trending],
        SortKey::WeightedScore => &[WeightedScore, UserScore, Score],
        SortKey::UserScore => &[UserScore, Score, WeightedScore],
        SortKey::Popularity => &[Popularity, UserScore, Favourites, Trending, Score],
        SortKey::Trending => &[Trending, UserScore, Popularity, Favourites, Score],
        SortKey::Favourites => &[Favourites, UserScore, WeightedScore, Score],
        SortKey::DateUpdated => &[UpdatedTime, StartTime, UserScore, Trending, Popularity, Score],
        SortKey::DateAdded => &[MediaId],
        SortKey::Date => &[StartTime, UserScore, Trending, Popularity, Score],
    }
}

/// The terms of the `ORDER BY`. Full ties keep media id order, so that pages never repeat or skip a media.
pub(super) fn order_terms(choice: MediaSortChoice) -> String {
    let direction = match choice.sort_direction {
        SortDirection::Descending => "DESC",
        SortDirection::Ascending => "ASC",
    };
    let mut terms: Vec<String> = chain(choice.sort_key)
        .iter()
        .map(|value| format!("{} {direction} NULLS LAST", value.expression()))
        .collect();
    terms.push("e.media_id".to_owned());
    terms.join(", ")
}
