//! The phone's fallback hosts. Not checked from a device yet.
const FALLBACK_PROBE_URL_GOOGLE: &str = "https://connectivitycheck.gstatic.com/generate_204";
const FALLBACK_PROBE_URL_CLOUDFLARE: &str = "https://cp.cloudflare.com/generate_204";
const FALLBACK_PROBE_URL_APPLE: &str = "https://captive.apple.com/hotspot-detect.html";

pub const PHONE_FALLBACK_PROBE_URLS: [&str; 3] = [
    FALLBACK_PROBE_URL_GOOGLE,
    FALLBACK_PROBE_URL_CLOUDFLARE,
    FALLBACK_PROBE_URL_APPLE,
];

pub const CONNECTIVITY_PROBE_TIMEOUT_MILLISECONDS: u32 = 5_000;
