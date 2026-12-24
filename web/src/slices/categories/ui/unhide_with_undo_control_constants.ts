export const UNHIDE_STEPS = { idle: 'idle', confirming: 'confirming' } as const;

export type unhide_step = (typeof UNHIDE_STEPS)[keyof typeof UNHIDE_STEPS];
