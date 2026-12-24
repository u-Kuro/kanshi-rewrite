import { fileURLToPath } from 'node:url';

export const COMMITTED_CONTRACTS_DIRECTORY = fileURLToPath(new URL('../../../../../contracts/anilist', import.meta.url));
