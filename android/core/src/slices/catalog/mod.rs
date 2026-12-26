//! AniList media records.
mod catalog_presence;
mod catalog_rows;
mod catalog_tables;
mod first_media_value;
mod initial_data_import;
mod media_entry;
mod media_entry_patch;
mod media_object_adapter;
mod media_object_adapter_constants;
mod media_object_lists;
mod media_page_adapter;
mod media_page_fetch;
mod media_page_fetch_constants;
mod media_raw_reading;
mod media_refresh_adapter;
mod media_tag_ranks;
mod page_queries;
mod tag_collection;
mod tag_collection_store;

#[cfg(test)]
mod initial_data_import_tests;
#[cfg(test)]
mod media_object_adapter_tests;
#[cfg(test)]
mod media_page_fetch_tests;
#[cfg(test)]
mod tag_collection_tests;

pub use catalog_presence::has_media_entries;
#[cfg(test)]
pub(crate) use catalog_rows::store_media;
pub use catalog_tables::{
    MEDIA_ENTRY_DETAILS_TABLE, MEDIA_ENTRY_TABLE, MEDIA_GENRE_TABLE, MEDIA_RELATION_TABLE, MEDIA_STUDIO_TABLE,
    MEDIA_TAG_TABLE, create_catalog_tables,
};
pub use initial_data_import::{ImportError, ImportReport, import_initial_data};
pub use media_entry::{
    FuzzyDate, MediaEntry, MediaEntryDetails, MediaId, MediaRelation, MediaStudio, MediaTag, MediaTitle, MediaTrailer,
};
pub use media_entry_patch::patch_media_entries_in;
pub use media_object_adapter::{AdaptedMedia, SkippedMedia, adapt_media_object};
pub use media_page_adapter::{MediaPage, MediaPageReport, UnrecognizedValueCount, adapt_media_page};
pub use media_page_fetch::{
    CollectedPages, MediaFetchFailure, MediaFetchFailureReason, MediaPageFetch, MediaPageReceiver,
};
pub use media_page_fetch_constants::{MEDIA_IDS_VARIABLE, PAGE_SIZE_VARIABLE};
pub use media_raw_reading::UnrecognizedValue;
pub use media_refresh_adapter::{AnsweredEpisode, MediaRefreshPatch, RefreshedMedia, read_media_refresh_page};
pub use media_tag_ranks::read_tag_ranks;
pub use page_queries::{MediaFetchDocuments, highest_media_id_query, latest_change_query, media_page_query};
pub use tag_collection::{TagCollection, fetch_due_tag_collection, tag_collection_query};
pub use tag_collection_store::{read_tag_collection, write_tag_collection};
