#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Connectivity<'url> {
    OnlineViaOwnHost(&'url str),
    OnlineViaFallback(&'url str),
    Offline,
}

/// `probe` answers true when any HTTP answer arrived. One URL at a time, so a working connection costs one request.
pub fn check_connectivity<'url>(
    own_host_probe_url: &'url str,
    fallback_probe_urls: &[&'url str],
    mut probe: impl FnMut(&str) -> bool,
) -> Connectivity<'url> {
    if probe(own_host_probe_url) {
        return Connectivity::OnlineViaOwnHost(own_host_probe_url);
    }
    fallback_probe_urls
        .iter()
        .copied()
        .find(|probe_url| probe(probe_url))
        .map_or(Connectivity::Offline, Connectivity::OnlineViaFallback)
}

#[cfg(test)]
mod tests {
    use super::*;

    const OWN_HOST: &str = "https://own-host.example/ping";
    const FIRST: &str = "https://first.example/ping";
    const SECOND: &str = "https://second.example/ping";
    const THIRD: &str = "https://third.example/ping";

    fn expect_check(answering_url: Option<&str>, expected: Connectivity, expected_visits: &[&str]) {
        let mut visited_urls = Vec::new();
        let result = check_connectivity(OWN_HOST, &[FIRST, SECOND, THIRD], |probe_url| {
            visited_urls.push(probe_url.to_owned());
            answering_url == Some(probe_url)
        });
        assert_eq!(result, expected);
        assert_eq!(visited_urls, expected_visits);
    }

    #[test]
    fn stops_at_the_first_answer() {
        expect_check(Some(OWN_HOST), Connectivity::OnlineViaOwnHost(OWN_HOST), &[OWN_HOST]);
        expect_check(
            Some(SECOND),
            Connectivity::OnlineViaFallback(SECOND),
            &[OWN_HOST, FIRST, SECOND],
        );
        expect_check(None, Connectivity::Offline, &[OWN_HOST, FIRST, SECOND, THIRD]);
    }
}
