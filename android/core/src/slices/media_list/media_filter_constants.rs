//! The filter values of `media_filter_constants.ts` that the SQL has to name.
pub(super) const SHOWN_LIST_NON_CUSTOM_DISLIKED: &str = "Non-Custom-Disliked";
pub(super) const SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED: &str = "Non-Custom-Semi-Disliked";
pub(super) const RELATIVE_SEASON_CURRENT: &str = "current_season";
pub(super) const RELATIVE_SEASON_NEXT: &str = "next_season";
pub(super) const RELATIVE_SEASON_PREVIOUS: &str = "previous_season";
pub(super) const RELATIVE_SEASON_ONGOING: &str = "ongoing_seasons";
pub(super) const RELATIVE_SEASON_FUTURE: &str = "future_seasons";
pub(super) const RELATIVE_SEASON_PAST: &str = "past_seasons";

/// The Status filter reads a media that is not on the list as this word.
pub(super) const USER_STATUS_NOT_ON_LIST: &str = "NOT_ON_LIST";
/// `AniList` stores this for a listed media without a score, so the Score filter reads it as unknown.
pub(super) const UNSCORED_USER_SCORE: u8 = 0;
