import { SEVERITY_ERROR } from '../../../kernel';

/** The worker error event is named like the error severity, so the one constant for that text is reused. */
export const ERROR_EVENT_TYPE = SEVERITY_ERROR;

export const RECOMMENDATION_WORKER_FAILED_MESSAGE = 'The recommendation worker stopped with an error';
