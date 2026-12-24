import { load_boosting_api, serve_recommendation_worker } from '../slices/recommendations';

serve_recommendation_worker(self, load_boosting_api);
