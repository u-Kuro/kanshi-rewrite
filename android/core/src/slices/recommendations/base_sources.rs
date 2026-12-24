//! The pairs and item values of one base, as `base_sources.ts`.
use super::affinity_base::AffinityBase;
use super::pair_entries::PairEntries;

#[derive(Debug)]
pub struct BaseSource<'lookup, 'media, Values> {
    pub entries: &'lookup PairEntries<'media>,
    pub values: &'lookup Values,
}

/// The bases, entries and values are listed in the same base order; none for a base that is not listed.
#[must_use]
pub fn base_source_of<'lookup, 'media, Values>(
    base: AffinityBase,
    bases: &[AffinityBase],
    entries_per_base: &'lookup [PairEntries<'media>],
    values_per_base: &'lookup [Values],
) -> Option<BaseSource<'lookup, 'media, Values>> {
    let base_position = bases.iter().position(|&own| own == base)?;
    Some(BaseSource {
        entries: entries_per_base.get(base_position)?,
        values: values_per_base.get(base_position)?,
    })
}
