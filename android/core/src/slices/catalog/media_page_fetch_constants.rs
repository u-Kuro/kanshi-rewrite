//! Names and limits of the media page requests.
pub(super) const MEDIA_PAGE_REQUEST_KIND: &str = "media_page_request";
pub(super) const HIGHEST_MEDIA_ID_REQUEST_KIND: &str = "highest_media_id_request";
pub(super) const LATEST_CHANGE_REQUEST_KIND: &str = "latest_change_request";

pub const PAGE_SIZE_VARIABLE: &str = "perPage";
pub(super) const MEDIA_TYPE_VARIABLE: &str = "mediaType";
pub const MEDIA_IDS_VARIABLE: &str = "mediaIds";
pub(super) const SORT_VARIABLE: &str = "sort";
pub(super) const SORT_BY_ID: &str = "ID";

/// Ids asked for by one window. No request sends the page argument, because `AniList` limits how far it reaches.
pub(super) const MEDIA_ID_WINDOW_SIZE: u32 = 1000;
