//! The fields a custom dislike can target (`custom_dislike_fields.ts`), and the one kind of condition each takes.
use crate::kernel::storage::stored_enum;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConditionKind {
    Set,
    Number,
    Switch,
}

macro_rules! custom_dislike_fields {
    ($($variant:ident = $wire_name:literal takes $kind:ident),+ $(,)?) => {
        stored_enum!(CustomDislikeField { $($variant = $wire_name),+ });

        impl CustomDislikeField {
            #[must_use]
            pub fn condition_kind(self) -> ConditionKind {
                match self {
                    $(Self::$variant => ConditionKind::$kind,)+
                }
            }
        }
    };
}

custom_dislike_fields!(
    Type = "type" takes Set,
    Score = "score" takes Number,
    AdjustedScore = "adjusted_score" takes Number,
    WeightedScore = "weighted_score" takes Number,
    Episodes = "episodes" takes Number,
    Chapters = "chapters" takes Number,
    Volumes = "volumes" takes Number,
    Duration = "duration" takes Number,
    CountryOfOrigin = "country_of_origin" takes Set,
    Popularity = "popularity" takes Number,
    Favourites = "favourites" takes Number,
    Format = "format" takes Set,
    Genres = "genres" takes Set,
    ReleaseStatus = "release_status" takes Set,
    Tags = "tags" takes Set,
    MainStudios = "main_studios" takes Set,
    CreditedStudios = "credited_studios" takes Set,
    StartYear = "start_year" takes Number,
    SeasonYear = "season_year" takes Number,
    Source = "source" takes Set,
    Licensed = "licensed" takes Switch,
);
