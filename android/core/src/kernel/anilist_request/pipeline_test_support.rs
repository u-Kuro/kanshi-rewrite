//! A run whose sleeps pass at once and whose answers come from a script.
use std::sync::{Arc, Mutex};

use serde_json::{Map, Value, json};

use super::{
    Answer, Cancelled, Clock, Failure, PipelineRequest, QueryVariant, RateLimiter, RequestPipeline, ResponseHeader,
    Transport, TransportError, TransportRequest, TransportResponse, VariantLabel,
};
use crate::kernel::contracts::{HttpsUrl, NonEmptyList};
use crate::kernel::locking::lock_ignoring_poison;

const RUN_START_MILLISECONDS: u64 = 1_000_000;

pub(crate) type Reply = Result<TransportResponse, TransportError>;
type Script = Box<dyn Fn(usize, u64) -> Reply + Send + Sync>;
type SleepHook = Box<dyn FnOnce() + Send>;

#[derive(Default)]
pub(crate) struct Timeline {
    pub passed_milliseconds: u64,
    pub sleeps: Vec<u64>,
    pub cancels_sleeps: bool,
    pub during_next_sleep: Option<SleepHook>,
}

#[derive(Default)]
pub(crate) struct FakeClock(pub Mutex<Timeline>);

impl Clock for FakeClock {
    fn now_milliseconds(&self) -> u64 {
        RUN_START_MILLISECONDS + lock_ignoring_poison(&self.0).passed_milliseconds
    }

    fn sleep_milliseconds(&self, duration_milliseconds: u64) -> Result<(), Cancelled> {
        let hook = {
            let mut timeline = lock_ignoring_poison(&self.0);
            if timeline.cancels_sleeps {
                return Err(Cancelled);
            }
            timeline.sleeps.push(duration_milliseconds);
            timeline.passed_milliseconds += duration_milliseconds;
            timeline.during_next_sleep.take()
        };
        if let Some(run_hook) = hook {
            run_hook();
        }
        Ok(())
    }
}

pub(crate) struct SentRequest {
    pub passed_milliseconds: u64,
    pub url: String,
    pub body_text: String,
    pub access_token: Option<String>,
}

pub(crate) struct ScriptedTransport {
    clock: Arc<FakeClock>,
    script: Script,
    pub sent: Mutex<Vec<SentRequest>>,
}

impl Transport for ScriptedTransport {
    fn send(&self, request: &TransportRequest) -> Reply {
        let passed_milliseconds = lock_ignoring_poison(&self.clock.0).passed_milliseconds;
        let mut sent = lock_ignoring_poison(&self.sent);
        sent.push(SentRequest {
            passed_milliseconds,
            url: request.url.clone(),
            body_text: request.body_text.clone(),
            access_token: request.access_token.clone(),
        });
        (self.script)(sent.len() - 1, passed_milliseconds)
    }
}

pub(crate) struct Run {
    pub clock: Arc<FakeClock>,
    pub transport: Arc<ScriptedTransport>,
    pub limiter: Arc<RateLimiter>,
    pub pipeline: RequestPipeline,
}

impl Run {
    /// The script gets the number of the call and the time passed since the run began.
    pub fn start(script: impl Fn(usize, u64) -> Reply + Send + Sync + 'static) -> Self {
        let clock = Arc::new(FakeClock::default());
        let transport = Arc::new(ScriptedTransport {
            clock: Arc::clone(&clock),
            script: Box::new(script),
            sent: Mutex::default(),
        });
        let limiter = Arc::<RateLimiter>::default();
        let pipeline = RequestPipeline::new(Arc::clone(&limiter), transport.clone(), clock.clone());
        Self {
            clock,
            transport,
            limiter,
            pipeline,
        }
    }

    pub fn send(&self) -> Result<Answer, Failure> {
        self.send_as(None, None)
    }

    pub fn send_as(&self, access_token: Option<&str>, manifest_url: Option<&HttpsUrl>) -> Result<Answer, Failure> {
        let mut query_variables = Map::new();
        query_variables.insert("page_size".to_owned(), Value::from(1));
        self.pipeline.send_request(&PipelineRequest {
            request_kind: "test_kind",
            variant_ladder: &two_variant_ladder(),
            query_variables: &query_variables,
            access_token,
            manifest_endpoint_url: manifest_url,
        })
    }

    pub fn send_times(&self) -> Vec<u64> {
        lock_ignoring_poison(&self.transport.sent)
            .iter()
            .map(|sent| sent.passed_milliseconds)
            .collect()
    }
}

fn two_variant_ladder() -> NonEmptyList<QueryVariant> {
    let variant = |label, query_text: &str| QueryVariant {
        label,
        query_text: query_text.to_owned(),
    };
    NonEmptyList::try_from(vec![
        variant(VariantLabel::CurrentNames, "query current"),
        variant(VariantLabel::Essential, "query essential"),
    ])
    .expect("two variants")
}

pub(crate) fn response(status: u16, headers: &[(&str, &str)], body_text: &str) -> TransportResponse {
    TransportResponse {
        status,
        headers: headers
            .iter()
            .map(|(name, value)| ResponseHeader {
                name: (*name).to_owned(),
                value: (*value).to_owned(),
            })
            .collect(),
        body_text: body_text.to_owned(),
    }
}

pub(crate) fn data_reply(headers: &[(&str, &str)]) -> TransportResponse {
    graphql_data_response(headers, &json!({ "found": true }))
}

pub(crate) fn graphql_data_response(headers: &[(&str, &str)], data: &Value) -> TransportResponse {
    response(200, headers, &json!({ "data": data }).to_string())
}

pub(crate) fn error_reply(status: u16, message: &str) -> TransportResponse {
    let body_text = json!({ "data": null, "errors": [{ "message": message }] }).to_string();
    response(status, &[], &body_text)
}

pub(crate) fn unreachable_reply() -> Reply {
    Err(TransportError::Unreachable("Failed to fetch".to_owned()))
}
