//! One sort: the key and the direction.
use serde::{Deserialize, Serialize};

wire_enum!(SortKey {
    AdjustedScore = "adjusted_score",
    Score = "score",
    WeightedScore = "weighted_score",
    UserScore = "user_score",
    Popularity = "popularity",
    Trending = "trending",
    Favourites = "favourites",
    DateUpdated = "date_updated",
    DateAdded = "date_added",
    Date = "date",
});
wire_enum!(SortDirection { Descending = "descending", Ascending = "ascending" });

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaSortChoice {
    pub sort_key: SortKey,
    pub sort_direction: SortDirection,
}
