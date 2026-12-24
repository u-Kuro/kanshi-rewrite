/** First guess, UNVERIFIED until a live check on a phone (P8e): Google's connectivity check URL used by Android. */
export const FALLBACK_PROBE_URL_GOOGLE = 'https://connectivitycheck.gstatic.com/generate_204';
/** First guess, UNVERIFIED until a live check on a phone (P8e): Cloudflare's captive portal check URL. */
export const FALLBACK_PROBE_URL_CLOUDFLARE = 'https://cp.cloudflare.com/generate_204';
/** First guess, UNVERIFIED until a live check on a phone (P8e): Apple's captive portal check; the https form is a guess. */
export const FALLBACK_PROBE_URL_APPLE = 'https://captive.apple.com/hotspot-detect.html';

/** Tried in this order on the phone only, after our own host failed (U22, D35). The web has none: cross-origin pings are limited. */
export const PHONE_FALLBACK_PROBE_URLS: readonly string[] = [
  FALLBACK_PROBE_URL_GOOGLE,
  FALLBACK_PROBE_URL_CLOUDFLARE,
  FALLBACK_PROBE_URL_APPLE,
];

export const CONNECTIVITY_ONLINE_VIA_OWN_HOST = 'online_via_own_host';
export const CONNECTIVITY_ONLINE_VIA_FALLBACK = 'online_via_fallback';
export const CONNECTIVITY_OFFLINE = 'offline';

export const CONNECTIVITY_PROBE_TIMEOUT_MILLISECONDS = 5_000;
