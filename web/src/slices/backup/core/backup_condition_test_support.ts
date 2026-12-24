import { CONDITION_KIND_NUMBER } from '../../../kernel';

export const UNRANGED_NUMBER_CONDITION = { condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: true } as const;
