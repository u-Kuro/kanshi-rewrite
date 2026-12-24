import type { recommendation_worker_factory } from '../slices/recommendations';

export const create_recommendation_worker: recommendation_worker_factory = () =>
  new Worker(new URL('../workers/recommendations_worker.ts', import.meta.url), { type: 'module' });
