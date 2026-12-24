use std::sync::Arc;

use kanshi_core::kernel::anilist_request::{Cancelled, Clock, Transport, TransportError, TransportRequest};

use crate::platform_seams::{
    ClockAdapter, PlatformClock, PlatformClockError, PlatformHttpRequest, PlatformHttpResponse, PlatformResponseHeader,
    PlatformTransport, PlatformTransportError, TransportAdapter,
};

const STATUS_OK: u16 = 200;
const URL_HEADER: &str = "x-request-url";
const REQUEST_URL: &str = "https://example.invalid/graphql";

/// Answers with what it was sent, or is unreachable when the body is empty.
struct EchoTransport;

impl PlatformTransport for EchoTransport {
    fn send(&self, request: PlatformHttpRequest) -> Result<PlatformHttpResponse, PlatformTransportError> {
        if request.body_text.is_empty() {
            return Err(PlatformTransportError::Unreachable { detail: request.url });
        }
        Ok(PlatformHttpResponse {
            status: STATUS_OK,
            headers: vec![PlatformResponseHeader {
                name: URL_HEADER.to_owned(),
                value: request.url,
            }],
            body_text: request.body_text,
        })
    }
}

struct CancelledClock;

impl PlatformClock for CancelledClock {
    fn now_milliseconds(&self) -> u64 {
        u64::MIN
    }

    fn sleep_milliseconds(&self, _duration_milliseconds: u64) -> Result<(), PlatformClockError> {
        Err(PlatformClockError::Cancelled)
    }
}

fn request_with(body_text: &str) -> TransportRequest {
    TransportRequest {
        url: REQUEST_URL.to_owned(),
        body_text: body_text.to_owned(),
        access_token: None,
    }
}

#[test]
fn the_transport_adapter_carries_a_request_and_its_answer() {
    let adapter = TransportAdapter(Arc::new(EchoTransport));
    let response = adapter.send(&request_with("{}")).ok().unwrap();
    assert_eq!((response.status, response.body_text.as_str()), (STATUS_OK, "{}"));
    assert_eq!(response.headers[0].value, REQUEST_URL);
    let failed = adapter.send(&request_with(""));
    assert!(matches!(failed, Err(TransportError::Unreachable(detail)) if detail == REQUEST_URL));
}

#[test]
fn the_clock_adapter_passes_a_cancel_on() {
    let adapter = ClockAdapter(Arc::new(CancelledClock));
    assert_eq!(adapter.sleep_milliseconds(u64::MAX), Err(Cancelled));
}
