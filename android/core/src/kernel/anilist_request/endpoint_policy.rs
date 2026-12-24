use super::pipeline_constants::ANILIST_GRAPHQL_URL;
use crate::kernel::contracts::HttpsUrl;

/// A request with a token always goes to the compiled-in address, so a bad manifest cannot steal a token.
/// Only an anonymous request may follow the address of the version manifest (architecture.md 17.3).
pub(super) fn resolve_endpoint_url(manifest_endpoint_url: Option<&HttpsUrl>, carries_access_token: bool) -> &str {
    match manifest_endpoint_url {
        Some(manifest_url) if !carries_access_token => manifest_url.as_str(),
        _ => ANILIST_GRAPHQL_URL,
    }
}
