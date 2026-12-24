//! The (row, item) pairs of one affinity base, as `pair_entries.ts`.
use std::collections::HashMap;

use super::feature_row::AffinityKey;
use super::math::numeric_array_math::{count_as_u32, mean_of};

/// The split of a banded base into the pairs ranked above their item's median and the rest.
#[derive(Debug, Clone, PartialEq)]
pub struct Banding {
    pub median_rank_of_item_code: Vec<f64>,
    pub is_strong_pair: Vec<bool>,
}

#[derive(Debug, Clone)]
pub struct PairEntries<'media> {
    pub item_codes: HashMap<AffinityKey<'media>, u32>,
    pub row_of_pair: Vec<u32>,
    pub item_code_of_pair: Vec<u32>,
    pub banding: Option<Banding>,
}

#[derive(Debug)]
pub struct PairEntriesBuilder<'media> {
    item_codes: HashMap<AffinityKey<'media>, u32>,
    row_of_pair: Vec<u32>,
    item_code_of_pair: Vec<u32>,
    /// Only a banded base keeps ranks.
    rank_of_pair: Option<Vec<f64>>,
}

fn median_of_sorted(sorted_ranks: &[f64]) -> f64 {
    let lower_middle_rank = sorted_ranks[(sorted_ranks.len() - 1) / 2];
    let upper_middle_rank = sorted_ranks[sorted_ranks.len() / 2];
    mean_of(&[lower_middle_rank, upper_middle_rank])
}

fn banding_of(item_code_of_pair: &[u32], rank_of_pair: &[f64], item_code_count: usize) -> Banding {
    let code_position = |item_code: u32| usize::try_from(item_code).unwrap_or(usize::MAX);
    let mut ranks_of_item_code: Vec<Vec<f64>> = vec![Vec::new(); item_code_count];
    for (&item_code, &rank) in item_code_of_pair.iter().zip(rank_of_pair) {
        ranks_of_item_code[code_position(item_code)].push(rank);
    }
    let median_rank_of_item_code: Vec<f64> = ranks_of_item_code
        .into_iter()
        .map(|mut ranks| {
            ranks.sort_by(f64::total_cmp);
            median_of_sorted(&ranks)
        })
        .collect();
    let is_strong_pair = item_code_of_pair
        .iter()
        .zip(rank_of_pair)
        .map(|(&item_code, &rank)| rank > median_rank_of_item_code[code_position(item_code)])
        .collect();
    Banding {
        median_rank_of_item_code,
        is_strong_pair,
    }
}

impl<'media> PairEntriesBuilder<'media> {
    #[must_use]
    pub fn new(is_banded: bool) -> Self {
        Self {
            item_codes: HashMap::new(),
            row_of_pair: Vec::new(),
            item_code_of_pair: Vec::new(),
            rank_of_pair: is_banded.then(Vec::new),
        }
    }

    /// The ranks are read only by a banded base, one per item.
    pub fn add_row_pairs(&mut self, row_index: u32, affinity_items: &[AffinityKey<'media>], pair_ranks: &[u8]) {
        assert!(
            self.rank_of_pair.is_none() || pair_ranks.len() >= affinity_items.len(),
            "a banded base needs one rank per item"
        );
        for &affinity_item in affinity_items {
            let new_code = count_as_u32(self.item_codes.len());
            let item_code = *self.item_codes.entry(affinity_item).or_insert(new_code);
            self.row_of_pair.push(row_index);
            self.item_code_of_pair.push(item_code);
        }
        if let Some(rank_of_pair) = &mut self.rank_of_pair {
            rank_of_pair.extend(
                pair_ranks
                    .iter()
                    .take(affinity_items.len())
                    .map(|&rank| f64::from(rank)),
            );
        }
    }

    #[must_use]
    pub fn finish(self) -> PairEntries<'media> {
        let banding = self
            .rank_of_pair
            .map(|ranks| banding_of(&self.item_code_of_pair, &ranks, self.item_codes.len()));
        PairEntries {
            item_codes: self.item_codes,
            row_of_pair: self.row_of_pair,
            item_code_of_pair: self.item_code_of_pair,
            banding,
        }
    }
}
