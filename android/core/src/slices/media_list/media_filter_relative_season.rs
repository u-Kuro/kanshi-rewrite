//! The relative season choices that fit a media, as `media_filter_relative_season.ts` lists them.
use std::num::NonZeroU16;

use super::media_filter_clause::SqlFragment;
use super::media_filter_constants::{
    RELATIVE_SEASON_CURRENT, RELATIVE_SEASON_FUTURE, RELATIVE_SEASON_NEXT, RELATIVE_SEASON_ONGOING,
    RELATIVE_SEASON_PAST, RELATIVE_SEASON_PREVIOUS,
};
use crate::kernel::anilist_enums::{MediaReleaseStatus, MediaSeason};
use crate::kernel::contracts::BoundedNumber;

const SEASONS_IN_YEAR_ORDER: [MediaSeason; SEASONS_PER_YEAR as usize] = [
    MediaSeason::Winter,
    MediaSeason::Spring,
    MediaSeason::Summer,
    MediaSeason::Fall,
];
pub(super) const MONTHS_PER_SEASON: u8 = 3;
const SEASONS_PER_YEAR: u8 = 4;

/// The season of a calendar month, counted in seasons since year 0, so that two seasons compare as two numbers.
#[must_use]
pub fn reference_season_index(year: NonZeroU16, month: BoundedNumber<1, 12>) -> u32 {
    let position = (month.get() - 1) / MONTHS_PER_SEASON;
    u32::from(year.get()) * u32::from(SEASONS_PER_YEAR) + u32::from(position)
}

/// `value_of` the place in the year of the season of the media `e`; `NULL` for no or an unknown season.
pub(super) fn season_case(value_of: impl Fn(u32) -> u32) -> String {
    let arms: Vec<String> = (0..)
        .zip(SEASONS_IN_YEAR_ORDER)
        .map(|(position, season)| {
            let name = MediaSeason::WIRE_NAMES[season as usize];
            format!(" WHEN '{name}' THEN {}", value_of(position))
        })
        .collect();
    format!("CASE e.season{} END", arms.concat())
}

/// No choice fits a media without a known season and season year.
pub(super) fn relative_season_values(reference_season_index: u32) -> SqlFragment {
    let position = season_case(|position| position);
    let offset = format!("e.season_year * {SEASONS_PER_YEAR} + {position} - {reference_season_index}");
    let release_open = [MediaReleaseStatus::Releasing, MediaReleaseStatus::NotYetReleased]
        .map(|status| format!("'{}'", MediaReleaseStatus::WIRE_NAMES[status as usize]))
        .join(", ");
    let choices = [
        (RELATIVE_SEASON_CURRENT, format!("{offset} = 0")),
        (RELATIVE_SEASON_NEXT, format!("{offset} = 1")),
        (RELATIVE_SEASON_PREVIOUS, format!("{offset} = -1")),
        (RELATIVE_SEASON_FUTURE, format!("{offset} > 0")),
        (RELATIVE_SEASON_PAST, format!("{offset} < 0")),
        (
            RELATIVE_SEASON_ONGOING,
            format!("{offset} = 0 OR ({offset} < 0 AND e.release_status IN ({release_open}))"),
        ),
    ];
    let selects = choices.map(|(choice, fits)| format!("SELECT '{choice}' WHERE {fits}"));
    SqlFragment::plain(selects.join(" UNION ALL "))
}
