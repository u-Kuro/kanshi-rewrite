//! The feature vocabulary and its groups (`algorithm_features.ts`, `algorithm_feature_groups.ts`).
use crate::kernel::storage::stored_enum;

stored_enum!(AlgorithmFeature {
    WeightedScore = "weighted_score",
    Popularity = "popularity",
    FavouritesRate = "favourites_rate",
    Duration = "duration",
    Volumes = "volumes",
    Chapters = "chapters",
    Episodes = "episodes",
    TagsCount = "tags_count",
    GenresCount = "genres_count",
    StudiosMainCount = "studios_main_count",
    StudiosCreditedCount = "studios_credited_count",
    RelationsCount = "relations_count",
    SeasonYear = "season_year",
    MediaType = "media_type",
    Format = "format",
    Season = "season",
    Country = "country",
    ReleaseStatus = "release_status",
    Origin = "origin",
    Genres = "genres",
    Tags = "tags",
    Relations = "relations",
    StudiosMain = "studios_main",
    StudiosCredited = "studios_credited",
});

/// The features in which a title has at most one named value.
pub const SINGLE_VALUE_FEATURES: [AlgorithmFeature; 6] = [
    AlgorithmFeature::MediaType,
    AlgorithmFeature::Format,
    AlgorithmFeature::Season,
    AlgorithmFeature::Country,
    AlgorithmFeature::ReleaseStatus,
    AlgorithmFeature::Origin,
];

/// The features in which a title can have several named values.
pub const MULTI_VALUE_FEATURES: [AlgorithmFeature; 5] = [
    AlgorithmFeature::Genres,
    AlgorithmFeature::Tags,
    AlgorithmFeature::Relations,
    AlgorithmFeature::StudiosMain,
    AlgorithmFeature::StudiosCredited,
];

impl AlgorithmFeature {
    /// Whether single values can be included or excluded; a number feature can only be switched off whole.
    #[must_use]
    pub fn has_named_values(self) -> bool {
        SINGLE_VALUE_FEATURES.contains(&self) || MULTI_VALUE_FEATURES.contains(&self)
    }
}

/// A group toggle sets all of its members. A feature may stand in no group.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AlgorithmFeatureGroup {
    Identity,
    Origin,
    Content,
    Production,
    ProductionBreadth,
    RelationsBreadth,
    Length,
    ContentBreadth,
}

impl AlgorithmFeatureGroup {
    pub const ALL: [Self; 8] = [
        Self::Identity,
        Self::Origin,
        Self::Content,
        Self::Production,
        Self::ProductionBreadth,
        Self::RelationsBreadth,
        Self::Length,
        Self::ContentBreadth,
    ];

    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Identity => "identity",
            Self::Origin => "origin",
            Self::Content => "content",
            Self::Production => "production",
            Self::ProductionBreadth => "production_breadth",
            Self::RelationsBreadth => "relations_breadth",
            Self::Length => "length",
            Self::ContentBreadth => "content_breadth",
        }
    }

    #[must_use]
    pub fn members(self) -> &'static [AlgorithmFeature] {
        use AlgorithmFeature as Feature;
        match self {
            Self::Identity => &[Feature::MediaType, Feature::Format],
            Self::Origin => &[Feature::Origin],
            Self::Content => &[Feature::Genres, Feature::Tags],
            Self::Production => &[Feature::StudiosMain, Feature::StudiosCredited],
            Self::ProductionBreadth => &[Feature::StudiosMainCount, Feature::StudiosCreditedCount],
            Self::RelationsBreadth => &[Feature::RelationsCount],
            Self::Length => &[
                Feature::Episodes,
                Feature::Chapters,
                Feature::Volumes,
                Feature::Duration,
            ],
            Self::ContentBreadth => &[Feature::GenresCount, Feature::TagsCount],
        }
    }
}

/// The features without a group toggle, in vocabulary order.
#[must_use]
pub fn ungrouped_features() -> Vec<AlgorithmFeature> {
    let is_grouped = |feature: &AlgorithmFeature| {
        AlgorithmFeatureGroup::ALL
            .iter()
            .any(|group| group.members().contains(feature))
    };
    AlgorithmFeature::ALL
        .iter()
        .copied()
        .filter(|feature| !is_grouped(feature))
        .collect()
}

/// The features the model trains on, in vocabulary order.
#[must_use]
pub fn included_features(excluded: &[AlgorithmFeature]) -> Vec<AlgorithmFeature> {
    AlgorithmFeature::ALL
        .iter()
        .copied()
        .filter(|feature| !excluded.contains(feature))
        .collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IncludedState {
    All,
    Mixed,
    None,
}

#[must_use]
pub fn included_state_of(features: &[AlgorithmFeature], excluded: &[AlgorithmFeature]) -> IncludedState {
    match features.iter().filter(|feature| excluded.contains(feature)).count() {
        0 => IncludedState::All,
        excluded_count if excluded_count == features.len() => IncludedState::None,
        _ => IncludedState::Mixed,
    }
}
