export const NUMBER_RANGE_MODE_INSIDE = 'inside';
export const NUMBER_RANGE_MODE_OUTSIDE = 'outside';
export const NUMBER_RANGE_MODE_GREATER_THAN = 'greater_than';
export const NUMBER_RANGE_MODE_LESS_THAN = 'less_than';
export const NUMBER_RANGE_MODE_GREATER_OR_EQUAL = 'greater_or_equal';
export const NUMBER_RANGE_MODE_LESS_OR_EQUAL = 'less_or_equal';
/** Modes that read two edges, then modes that read one. */
export const NUMBER_SPAN_MODES = [NUMBER_RANGE_MODE_INSIDE, NUMBER_RANGE_MODE_OUTSIDE] as const;
export const NUMBER_BOUND_MODES = [NUMBER_RANGE_MODE_GREATER_THAN, NUMBER_RANGE_MODE_LESS_THAN, NUMBER_RANGE_MODE_GREATER_OR_EQUAL, NUMBER_RANGE_MODE_LESS_OR_EQUAL] as const;
export const NUMBER_RANGE_MODES = [...NUMBER_SPAN_MODES, ...NUMBER_BOUND_MODES] as const;
