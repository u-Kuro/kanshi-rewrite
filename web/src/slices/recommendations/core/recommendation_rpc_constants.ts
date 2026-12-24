/** The name of the rpc method that runs one recommendation build in the worker. */
export const BUILD_RECOMMENDATIONS_METHOD_NAME = 'recommendations.build';

/** The kind of the one-way message that reports how far a build is; it carries no request id because one worker runs one build (D109). */
export const RECOMMENDATION_PROGRESS_KIND = 'recommendation-progress';
