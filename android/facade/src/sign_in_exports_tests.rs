use std::sync::Arc;

use crate::core_facade::KanshiCore;
use crate::platform_seams::{PlatformHttpRequest, PlatformHttpResponse, PlatformTransport, PlatformTransportError};
use crate::sign_in_exports::{AccountSignIn, SignInResult};
use crate::test_support::{FixedVault, NOW_MILLISECONDS, ScratchDirectory, SleepingClock};

const REDIRECT_FRAGMENT: &str = "access_token=fresh-token&token_type=Bearer";

struct FakeViewer;

impl PlatformTransport for FakeViewer {
    fn send(&self, _request: PlatformHttpRequest) -> Result<PlatformHttpResponse, PlatformTransportError> {
        Ok(PlatformHttpResponse {
            status: 200,
            headers: Vec::new(),
            body_text: r#"{"data":{"Viewer":{"id":1,"name":"reader"}}}"#.to_owned(),
        })
    }
}

#[test]
fn a_redirect_signs_in_only_while_a_sign_in_is_waiting() {
    let scratch = ScratchDirectory::new("sign-in");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let sign_in = AccountSignIn::new(
        Arc::clone(&core),
        Arc::new(FakeViewer),
        Arc::new(SleepingClock::default()),
        Arc::new(FixedVault),
    )
    .unwrap();
    let complete = || sign_in.complete_sign_in(REDIRECT_FRAGMENT.to_owned()).unwrap();
    assert_eq!(complete(), SignInResult::Ignored);

    assert_eq!(
        sign_in.begin_sign_in("7".to_owned()).unwrap(),
        "https://anilist.co/api/v2/oauth/authorize?client_id=7&response_type=token"
    );
    assert_eq!(complete(), SignInResult::SignedIn);
    let summary = core.read_account_summary(NOW_MILLISECONDS).unwrap().unwrap();
    assert_eq!(summary.user_name, "reader");
}
