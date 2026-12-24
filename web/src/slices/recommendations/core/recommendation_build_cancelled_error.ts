const CANCELLED_ERROR_NAME = 'recommendation_build_cancelled_error';
const CANCELLED_ERROR_MESSAGE = 'The recommendation build was cancelled';

/** What the result of a recommendation build is rejected with when its caller cancels the build. */
export class recommendation_build_cancelled_error extends Error {
  constructor() {
    super(CANCELLED_ERROR_MESSAGE);
    this.name = CANCELLED_ERROR_NAME;
  }
}
