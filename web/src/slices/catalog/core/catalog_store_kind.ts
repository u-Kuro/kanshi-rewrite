import { CATALOG_DETAILS_STORE_NAME, CATALOG_RECORDS_STORE_NAME } from './catalog_storage_constants';

/** The two record stores of the catalog: the hot entries every list reads, and the cold details only the details popup reads. */
export const CATALOG_STORE_KINDS = { entries: 'hot_entries', details: 'cold_details' } as const;

export type catalog_store_kind = (typeof CATALOG_STORE_KINDS)[keyof typeof CATALOG_STORE_KINDS];

const RECORD_STORE_NAMES_BY_KIND: Readonly<Record<catalog_store_kind, string>> = {
  [CATALOG_STORE_KINDS.entries]: CATALOG_RECORDS_STORE_NAME,
  [CATALOG_STORE_KINDS.details]: CATALOG_DETAILS_STORE_NAME,
};

/** Every record store, so creating them and deleting old generations cover both kinds. */
export const ALL_RECORD_STORE_NAMES: readonly string[] = Object.values(RECORD_STORE_NAMES_BY_KIND);

export function record_store_name_of(store_kind: catalog_store_kind): string {
  return RECORD_STORE_NAMES_BY_KIND[store_kind];
}
