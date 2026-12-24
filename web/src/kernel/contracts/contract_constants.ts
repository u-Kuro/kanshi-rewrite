export const CONTAINER_KIND_INITIAL_DATA = 'initial_data';
export const CONTAINER_KIND_BACKUP = 'backup';
export const CONTAINER_KINDS = [CONTAINER_KIND_INITIAL_DATA, CONTAINER_KIND_BACKUP] as const;

export const SUPPORTED_CONTAINER_FORMAT_VERSIONS = [1] as const;

export const RELEASE_LABEL_PATTERN = /^\d{4}(\.\d{2}){4}$/;
export const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
export const HTTPS_URL_PATTERN = /^https:\/\/\S+$/;

export const MINIMUM_ABOVE_RELEASE_MESSAGE = 'minimumReleaseNumber must not be above releaseNumber';
