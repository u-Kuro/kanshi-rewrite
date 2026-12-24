//! The token of the implicit grant redirect.
use std::time::Duration;

use serde::Deserialize;

const FRAGMENT_PREFIX: char = '#';
const PARAMETER_SEPARATOR: char = '&';
const ACCESS_TOKEN_PARAMETER: &str = "access_token";
const TOKEN_SEGMENT_SEPARATOR: char = '.';
const TOKEN_PAYLOAD_SEGMENT: usize = 1;
const LOGIN_PENDING_MS: u64 = 10 * 60 * 1_000;

/// No `Debug`: it holds the access token.
pub struct ReceivedToken {
    pub access_token: String,
    /// `None` when the token payload cannot be read; a refused request then reports the expiry.
    pub expires_at_ms: Option<u64>,
}

#[derive(Deserialize)]
struct TokenClaims {
    exp: f64,
}

/// The URL-safe or plain base64 alphabet, padded or not.
fn decode_base64(segment: &str) -> Option<Vec<u8>> {
    let mut bytes = Vec::with_capacity(segment.len());
    let mut bit_buffer = 0_u32;
    let mut bit_count = 0_u32;
    for symbol in segment.trim_end_matches('=').bytes() {
        let value = match symbol {
            b'A'..=b'Z' => symbol - b'A',
            b'a'..=b'z' => symbol - b'a' + 26,
            b'0'..=b'9' => symbol - b'0' + 52,
            b'-' | b'+' => 62,
            b'_' | b'/' => 63,
            _ => return None,
        };
        bit_buffer = (bit_buffer << 6) | u32::from(value);
        bit_count += 6;
        if bit_count >= u8::BITS {
            bit_count -= u8::BITS;
            bytes.push(u8::try_from((bit_buffer >> bit_count) & u32::from(u8::MAX)).ok()?);
        }
    }
    Some(bytes)
}

/// For timing and display only, never trusted for security: the signature is not checked.
fn read_expiry_ms(access_token: &str) -> Option<u64> {
    let payload_segment = access_token.split(TOKEN_SEGMENT_SEPARATOR).nth(TOKEN_PAYLOAD_SEGMENT)?;
    let claims: TokenClaims = serde_json::from_slice(&decode_base64(payload_segment)?).ok()?;
    u64::try_from(Duration::try_from_secs_f64(claims.exp).ok()?.as_millis()).ok()
}

/// The token `AniList` put in the fragment of the redirect address, or `None` when the fragment holds none.
#[must_use]
pub fn read_redirect_token(page_fragment: &str) -> Option<ReceivedToken> {
    let access_token = page_fragment
        .strip_prefix(FRAGMENT_PREFIX)
        .unwrap_or(page_fragment)
        .split(PARAMETER_SEPARATOR)
        .filter_map(|parameter| parameter.split_once('='))
        .find(|(name, value)| *name == ACCESS_TOKEN_PARAMETER && !value.is_empty())?
        .1;
    Some(ReceivedToken {
        access_token: access_token.to_owned(),
        expires_at_ms: read_expiry_ms(access_token),
    })
}

#[must_use]
pub fn is_token_expired(expires_at_ms: Option<u64>, now_ms: u64) -> bool {
    expires_at_ms.is_some_and(|expiry| now_ms >= expiry)
}

/// A token is accepted only shortly after this app started a sign-in, which stands in for the state
/// parameter `AniList` lacks.
#[must_use]
pub fn is_sign_in_pending(started_at_ms: Option<u64>, now_ms: u64) -> bool {
    started_at_ms
        .and_then(|started| now_ms.checked_sub(started))
        .is_some_and(|elapsed| elapsed <= LOGIN_PENDING_MS)
}
