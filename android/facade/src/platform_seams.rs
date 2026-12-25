//! What the platform does for the core, written by the app in Kotlin (later Swift).
use std::fmt;
use std::sync::Arc;

use kanshi_core::kernel::anilist_request::{
    Cancelled, Clock, RateLimiter, RequestPipeline, ResponseHeader, Transport, TransportError, TransportRequest,
    TransportResponse,
};

/// No `Debug`: it holds the access token.
#[derive(uniffi::Record)]
pub struct PlatformHttpRequest {
    pub url: String,
    pub body_text: String,
    pub access_token: Option<String>,
}

#[derive(uniffi::Record)]
pub struct PlatformResponseHeader {
    pub name: String,
    pub value: String,
}

#[derive(uniffi::Record)]
pub struct PlatformHttpResponse {
    pub status: u16,
    pub headers: Vec<PlatformResponseHeader>,
    pub body_text: String,
}

#[derive(Debug, uniffi::Error)]
pub enum PlatformTransportError {
    Cancelled,
    Unreachable { detail: String },
}

impl fmt::Display for PlatformTransportError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Cancelled => formatter.write_str("cancelled"),
            Self::Unreachable { detail } => write!(formatter, "unreachable: {detail}"),
        }
    }
}

impl std::error::Error for PlatformTransportError {}

/// An unexpected Kotlin exception becomes a failed request, not a crash.
impl From<uniffi::UnexpectedUniFFICallbackError> for PlatformTransportError {
    fn from(error: uniffi::UnexpectedUniFFICallbackError) -> Self {
        Self::Unreachable { detail: error.reason }
    }
}

#[derive(Debug, uniffi::Error)]
pub enum PlatformClockError {
    Cancelled,
}

impl fmt::Display for PlatformClockError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("cancelled")
    }
}

impl std::error::Error for PlatformClockError {}

/// An unexpected Kotlin exception ends the wait the same way a cancel does.
impl From<uniffi::UnexpectedUniFFICallbackError> for PlatformClockError {
    fn from(_error: uniffi::UnexpectedUniFFICallbackError) -> Self {
        Self::Cancelled
    }
}

#[uniffi::export(with_foreign)]
pub trait PlatformTransport: Send + Sync {
    /// # Errors
    /// When the run is cancelled or no response arrives.
    fn send(&self, request: PlatformHttpRequest) -> Result<PlatformHttpResponse, PlatformTransportError>;
}

#[uniffi::export(with_foreign)]
pub trait PlatformClock: Send + Sync {
    /// Counted from the Unix epoch.
    fn now_milliseconds(&self) -> u64;

    /// # Errors
    /// When the run is cancelled before the time is up.
    fn sleep_milliseconds(&self, duration_milliseconds: u64) -> Result<(), PlatformClockError>;
}

#[derive(Debug, uniffi::Error)]
pub enum PlatformTokenError {
    Unreadable { detail: String },
}

impl fmt::Display for PlatformTokenError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unreadable { detail } => write!(formatter, "the token is unreadable: {detail}"),
        }
    }
}

impl std::error::Error for PlatformTokenError {}

impl From<uniffi::UnexpectedUniFFICallbackError> for PlatformTokenError {
    fn from(error: uniffi::UnexpectedUniFFICallbackError) -> Self {
        Self::Unreadable { detail: error.reason }
    }
}

/// Opens what the platform sealed (Android Keystore), so only sealed tokens are stored.
#[uniffi::export(with_foreign)]
pub trait PlatformTokenVault: Send + Sync {
    /// # Errors
    /// When the sealed token cannot be opened, for example after its key was lost.
    fn open_token(&self, sealed_access_token: String) -> Result<String, PlatformTokenError>;

    /// # Errors
    /// When the platform key store refuses.
    fn seal_token(&self, access_token: String) -> Result<String, PlatformTokenError>;
}

pub struct TransportAdapter(pub Arc<dyn PlatformTransport>);

impl Transport for TransportAdapter {
    fn send(&self, request: &TransportRequest) -> Result<TransportResponse, TransportError> {
        let platform_request = PlatformHttpRequest {
            url: request.url.clone(),
            body_text: request.body_text.clone(),
            access_token: request.access_token.clone(),
        };
        match self.0.send(platform_request) {
            Ok(response) => Ok(TransportResponse {
                status: response.status,
                headers: response
                    .headers
                    .into_iter()
                    .map(|header| ResponseHeader {
                        name: header.name,
                        value: header.value,
                    })
                    .collect(),
                body_text: response.body_text,
            }),
            Err(PlatformTransportError::Cancelled) => Err(TransportError::Cancelled),
            Err(PlatformTransportError::Unreachable { detail }) => Err(TransportError::Unreachable(detail)),
        }
    }
}

pub struct ClockAdapter(pub Arc<dyn PlatformClock>);

impl Clock for ClockAdapter {
    fn now_milliseconds(&self) -> u64 {
        self.0.now_milliseconds()
    }

    fn sleep_milliseconds(&self, duration_milliseconds: u64) -> Result<(), Cancelled> {
        self.0
            .sleep_milliseconds(duration_milliseconds)
            .map_err(|PlatformClockError::Cancelled| Cancelled)
    }
}

pub(crate) fn request_pipeline(
    transport: Arc<dyn PlatformTransport>,
    clock: Arc<dyn PlatformClock>,
) -> RequestPipeline {
    RequestPipeline::new(
        RateLimiter::process_wide(),
        Arc::new(TransportAdapter(transport)),
        Arc::new(ClockAdapter(clock)),
    )
}
