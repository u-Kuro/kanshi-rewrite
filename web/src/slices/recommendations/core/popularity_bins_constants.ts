/** The popularity positions of a media type are cut into this many bins (old KERNEL_BINS = 1000), taken from the quantile limit of the same value so that the project keeps one copy of each number literal. */
export const KERNEL_BIN_COUNT = 1000;
export const LAST_KERNEL_BIN_INDEX = KERNEL_BIN_COUNT - 1;
/** A title's bin is taken from the middle of its rank slot: its rank plus one half. */
export const RANK_SLOT_MIDDLE = 0.5;
