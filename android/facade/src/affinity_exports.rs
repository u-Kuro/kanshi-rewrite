//! The reads of the affinities screen.
use kanshi_core::slices::recommendations::{AffinityKind, BarStanding, GroupBars, read_group_bars, read_title_bars};

use crate::category_exports::parse_media_id;
use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum AffinityTaste {
    Likes,
    Dislikes,
    Others,
}

/// How one bar is drawn: a value the model is not fed has no taste, value or length.
#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum AffinityStanding {
    Fed {
        affinity_value: f64,
        taste: AffinityTaste,
        bar_share: f64,
    },
    Unfed {
        tag_rank: Option<u8>,
    },
}

#[derive(Debug, PartialEq, uniffi::Record)]
pub struct AffinityBarItem {
    pub item_name: String,
    pub standing: AffinityStanding,
}

#[derive(Debug, PartialEq, uniffi::Record)]
pub struct AffinityGroupBars {
    pub group_name: String,
    pub bars: Vec<AffinityBarItem>,
}

fn shown_standing(standing: BarStanding) -> AffinityStanding {
    match standing {
        BarStanding::Fed {
            affinity_value,
            kind,
            bar_share,
        } => AffinityStanding::Fed {
            affinity_value,
            taste: match kind {
                AffinityKind::Favorite => AffinityTaste::Likes,
                AffinityKind::Disliked => AffinityTaste::Dislikes,
                AffinityKind::Other => AffinityTaste::Others,
            },
            bar_share,
        },
        BarStanding::Unfed { tag_rank } => AffinityStanding::Unfed { tag_rank },
    }
}

fn shown_groups(groups: Vec<GroupBars>) -> Vec<AffinityGroupBars> {
    groups
        .into_iter()
        .map(|group| AffinityGroupBars {
            group_name: group.group_name,
            bars: group
                .bars
                .into_iter()
                .map(|bar| AffinityBarItem {
                    item_name: bar.item_name,
                    standing: shown_standing(bar.standing),
                })
                .collect(),
        })
        .collect()
}

#[uniffi::export]
impl KanshiCore {
    /// Every ranked feature group of the last run; empty before the first run.
    ///
    /// # Errors
    /// The store fails.
    pub fn read_affinity_groups(&self) -> Result<Vec<AffinityGroupBars>, FacadeError> {
        Ok(shown_groups(read_group_bars(&self.locked_connection())?))
    }

    /// The same ranking over only the items one title has.
    ///
    /// # Errors
    /// A zero media id, or the store fails.
    pub fn read_title_affinity_groups(&self, media_id: u32) -> Result<Vec<AffinityGroupBars>, FacadeError> {
        let media_id = parse_media_id(media_id)?;
        Ok(shown_groups(read_title_bars(&self.locked_connection(), media_id)?))
    }
}
