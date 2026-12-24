import * as valibot from 'valibot';
import training_params_text from '../../../../../contracts/training_params.json?raw';
import { training_params_schema } from './recommendation_rpc_contract';

/** The model settings found by the owner's own experiment tool; the file is shared so that the Android app trains the same way. */
export const DEFAULT_TRAINING_PARAMS = valibot.parse(training_params_schema, JSON.parse(training_params_text));
