//! What a score is weighed against in one pool of media, as `media_score_modes.ts`.
use super::math::numeric_array_math::mean_or_zero;
use crate::kernel::anilist_enums::MediaFormat;

/// The formats whose popularity is compared among themselves.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PopularityKind {
    Anime,
    Manga,
    Novel,
}

#[must_use]
pub fn format_popularity_kind(format: Option<MediaFormat>) -> Option<PopularityKind> {
    match format? {
        MediaFormat::Tv
        | MediaFormat::TvShort
        | MediaFormat::Movie
        | MediaFormat::Special
        | MediaFormat::Ova
        | MediaFormat::Ona => Some(PopularityKind::Anime),
        MediaFormat::Manga | MediaFormat::OneShot => Some(PopularityKind::Manga),
        MediaFormat::Novel => Some(PopularityKind::Novel),
        MediaFormat::Music | MediaFormat::Unrecognized => None,
    }
}

/// An unknown, zero, negative or endless number counts as none.
#[must_use]
pub fn positive_finite(candidate: Option<f64>) -> Option<f64> {
    candidate.filter(|value| value.is_finite() && *value > 0.0)
}

/// What the score of one media is adjusted by.
#[derive(Debug, Clone, Copy)]
pub struct ScoreSource {
    pub format: Option<MediaFormat>,
    pub weighted_score: Option<f64>,
    pub popularity: Option<f64>,
}

/// The mean popularity of each kind.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct PopularityModes {
    pub anime: f64,
    pub manga: f64,
    pub novel: f64,
}

/// The means of one pool; 0 where nothing was counted.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct MediaScoreModes {
    pub weighted_score_mode: f64,
    pub popularity_mode_by_kind: PopularityModes,
    pub maximum_popularity_mode: f64,
}

impl MediaScoreModes {
    /// A format of no kind is compared with the largest mode.
    #[must_use]
    pub fn popularity_threshold_for(&self, format: Option<MediaFormat>) -> f64 {
        match format_popularity_kind(format) {
            Some(PopularityKind::Anime) => self.popularity_mode_by_kind.anime,
            Some(PopularityKind::Manga) => self.popularity_mode_by_kind.manga,
            Some(PopularityKind::Novel) => self.popularity_mode_by_kind.novel,
            None => self.maximum_popularity_mode,
        }
    }
}

#[must_use]
pub fn collect_media_score_modes(pool: &[ScoreSource]) -> MediaScoreModes {
    let weighted_scores: Vec<f64> = pool
        .iter()
        .filter_map(|media| positive_finite(media.weighted_score))
        .collect();
    let popularity_mode_of = |kind| {
        let popularities: Vec<f64> = pool
            .iter()
            .filter(|media| format_popularity_kind(media.format) == Some(kind))
            .filter_map(|media| positive_finite(media.popularity))
            .collect();
        mean_or_zero(&popularities)
    };
    let modes = PopularityModes {
        anime: popularity_mode_of(PopularityKind::Anime),
        manga: popularity_mode_of(PopularityKind::Manga),
        novel: popularity_mode_of(PopularityKind::Novel),
    };
    MediaScoreModes {
        weighted_score_mode: mean_or_zero(&weighted_scores),
        popularity_mode_by_kind: modes,
        maximum_popularity_mode: modes.anime.max(modes.manga).max(modes.novel),
    }
}
