//! What the platform does for the core: HTTP and sleeping (D-P9d-http). One pair of them belongs to one run.

/// The run was cancelled while it waited or sent.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Cancelled;

pub trait Clock: Send + Sync {
    /// Counted from the Unix epoch, because the rate limit reset header is an epoch time.
    fn now_milliseconds(&self) -> u64;

    /// # Errors
    /// `Cancelled` when the run is cancelled before the time is up.
    fn sleep_milliseconds(&self, duration_milliseconds: u64) -> Result<(), Cancelled>;
}

/// No `Debug`: it holds the access token.
pub struct TransportRequest {
    pub url: String,
    pub body_text: String,
    pub access_token: Option<String>,
}

pub struct ResponseHeader {
    pub name: String,
    pub value: String,
}

pub struct TransportResponse {
    pub status: u16,
    pub headers: Vec<ResponseHeader>,
    pub body_text: String,
}

impl TransportResponse {
    /// Header names are not case sensitive.
    pub(super) fn header(&self, header_name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|header| header.name.eq_ignore_ascii_case(header_name))
            .map(|header| header.value.as_str())
    }
}

pub enum TransportError {
    Cancelled,
    /// No answer arrived at all. The pipeline treats this as an outage.
    Unreachable(String),
}

/// A transport never follows a redirect.
pub trait Transport: Send + Sync {
    /// # Errors
    /// `Cancelled` for a cancelled run, `Unreachable` when no answer arrived.
    fn send(&self, request: &TransportRequest) -> Result<TransportResponse, TransportError>;
}
