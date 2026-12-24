//! The year of a title plus the share of that year passed at its start, as `decimal_season_year.ts`.
use super::feature_media::FeatureMedia;
use crate::kernel::anilist_enums::MediaSeason;
use crate::kernel::contracts::BoundedNumber;

const MIDDLE_OF_YEAR: f64 = 0.5;
const COMMON_YEAR_DAYS: u16 = 365;
const FEBRUARY: u8 = 2;
/// The days of a common year before each month.
const DAYS_BEFORE_MONTH: [u16; 12] = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

fn is_leap_year(year: u16) -> bool {
    year.is_multiple_of(4) && (!year.is_multiple_of(100) || year.is_multiple_of(400))
}

fn first_month_of(season: MediaSeason) -> Option<u8> {
    match season {
        MediaSeason::Winter => Some(1),
        MediaSeason::Spring => Some(4),
        MediaSeason::Summer => Some(7),
        MediaSeason::Fall => Some(10),
        MediaSeason::Unrecognized => None,
    }
}

/// The days of the year before the start: by the start month and day, else by the season; none when neither is known.
fn start_day_index_of(media: &FeatureMedia, year: u16) -> Option<u16> {
    let (month, day) = match media.start_date.month {
        Some(month) => (month.get(), media.start_date.day.map_or(1, BoundedNumber::get)),
        None => (first_month_of(media.season?)?, 1),
    };
    let leap_day = u16::from(month > FEBRUARY && is_leap_year(year));
    // A day past the end of its month rolls into the next one.
    Some(DAYS_BEFORE_MONTH[usize::from(month - 1)] + leap_day + u16::from(day - 1))
}

/// The season year, else the start year; NaN when neither is known.
#[must_use]
pub fn decimal_season_year_of(media: &FeatureMedia) -> f64 {
    let Some(year) = media.season_year.or(media.start_date.year) else {
        return f64::NAN;
    };
    let year = year.get();
    let year_days = COMMON_YEAR_DAYS + u16::from(is_leap_year(year));
    let share =
        start_day_index_of(media, year).map_or(MIDDLE_OF_YEAR, |day_index| f64::from(day_index) / f64::from(year_days));
    f64::from(year) + share
}
