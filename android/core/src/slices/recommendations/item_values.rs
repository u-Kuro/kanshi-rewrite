//! The values of the items of one affinity base, one band at a time, as `item_values.ts`.
use std::cell::OnceCell;

use super::list_evidence::ListEvidence;
use super::math::beta_moment_prior::beta_moment_prior;
use super::math::numeric_array_math::count_as_number;
use super::math::value_statistics::rank_minimum;
use super::pair_entries::PairEntries;

const LIFT_PRIOR: f64 = 1.0;
const RANK_TIE_BREAK_WEIGHT: f64 = 1e-4;

/// Which pairs of a banded base count; a base without bands counts all of them.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Band {
    All,
    Strong,
    Weak,
}

/// One value per item and band, each computed when first asked for.
type PerBand = [OnceCell<Vec<f64>>; 3];

#[derive(Debug)]
pub struct ItemValues<'pool, 'media> {
    pub liked_ratio_of_item: Vec<f64>,
    pub liked_titles_of_item: Vec<f64>,
    liked_share_rank_of_item: Vec<u32>,
    entries: &'pool PairEntries<'media>,
    evidence: &'pool ListEvidence,
    lifts: PerBand,
    tastes: PerBand,
    affinities: PerBand,
}

fn flag_value(flag: bool) -> f64 {
    f64::from(u8::from(flag))
}

fn totals_per_item(entries: &PairEntries<'_>, value_of_row: impl Fn(usize) -> f64, band: Band) -> Vec<f64> {
    let position = |number: u32| usize::try_from(number).unwrap_or(usize::MAX);
    let mut totals = vec![0.0; entries.item_codes.len()];
    let pairs = entries.row_of_pair.iter().zip(&entries.item_code_of_pair);
    for (pair_position, (&row, &item_code)) in pairs.enumerate() {
        let is_selected = match (&entries.banding, band) {
            (None, _) | (_, Band::All) => true,
            (Some(banding), Band::Strong) => banding.is_strong_pair[pair_position],
            (Some(banding), Band::Weak) => !banding.is_strong_pair[pair_position],
        };
        if is_selected {
            totals[position(item_code)] += value_of_row(position(row));
        }
    }
    totals
}

impl<'pool, 'media> ItemValues<'pool, 'media> {
    #[must_use]
    pub fn new(entries: &'pool PairEntries<'media>, evidence: &'pool ListEvidence) -> Self {
        let fitted_titles = totals_per_item(entries, |row| flag_value(evidence.fitted[row]), Band::All);
        let liked_titles = totals_per_item(entries, |row| flag_value(evidence.high[row]), Band::All);
        let not_liked_titles: Vec<f64> = fitted_titles
            .iter()
            .zip(&liked_titles)
            .map(|(fitted, liked)| fitted - liked)
            .collect();
        // The prior counts the not liked titles as its successes, so its failures stand for liked titles.
        let prior = beta_moment_prior(&not_liked_titles, &fitted_titles);
        let prior_strength = prior.pseudo_successes + prior.pseudo_failures;
        let prior_liked_share = prior.pseudo_failures / prior_strength;
        let negated_not_liked_shares: Vec<f64> = fitted_titles
            .iter()
            .zip(&not_liked_titles)
            .map(|(count, not_liked)| -((not_liked + prior.pseudo_successes) / (count + prior_strength)))
            .collect();
        let liked_ratio_of_item = fitted_titles
            .iter()
            .zip(&liked_titles)
            .map(|(count, liked)| {
                if prior_liked_share > 0.0 {
                    (liked + prior.pseudo_failures) / (count + prior_strength) / prior_liked_share
                } else {
                    1.0
                }
            })
            .collect();
        Self {
            liked_ratio_of_item,
            liked_titles_of_item: liked_titles,
            liked_share_rank_of_item: rank_minimum(&negated_not_liked_shares),
            entries,
            evidence,
            lifts: PerBand::default(),
            tastes: PerBand::default(),
            affinities: PerBand::default(),
        }
    }

    pub fn lift_of_band(&self, band: Band) -> &[f64] {
        self.lifts[band as usize].get_or_init(|| {
            let picked = totals_per_item(self.entries, |row| flag_value(self.evidence.picked[row]), band);
            let expected = totals_per_item(self.entries, |row| self.evidence.expected_pick_share[row], band);
            picked
                .iter()
                .zip(&expected)
                .map(|(count, expected_picks)| (count + LIFT_PRIOR) / (expected_picks + LIFT_PRIOR))
                .collect()
        })
    }

    pub fn taste_of_band(&self, band: Band) -> &[f64] {
        self.tastes[band as usize].get_or_init(|| {
            self.lift_of_band(band)
                .iter()
                .zip(&self.liked_ratio_of_item)
                .map(|(lift, liked_ratio)| {
                    let odds = lift * liked_ratio;
                    odds / (1.0 + odds)
                })
                .collect()
        })
    }

    /// The place of each item among all, from 0 to 1.
    pub fn affinity_of_band(&self, band: Band) -> &[f64] {
        self.affinities[band as usize].get_or_init(|| {
            let blended_ranks: Vec<f64> = rank_minimum(self.lift_of_band(band))
                .into_iter()
                .zip(&self.liked_share_rank_of_item)
                .map(|(lift_rank, &share_rank)| {
                    let (lift_rank, share_rank) = (f64::from(lift_rank), f64::from(share_rank));
                    f64::midpoint(lift_rank, share_rank) + lift_rank.min(share_rank) * RANK_TIE_BREAK_WEIGHT
                })
                .collect();
            let positions = rank_minimum(&blended_ranks);
            let last_position = count_as_number(positions.len().saturating_sub(1).max(1));
            positions
                .into_iter()
                .map(|position| (f64::from(position) - 1.0) / last_position)
                .collect()
        })
    }
}
