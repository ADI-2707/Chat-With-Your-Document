import { env } from '@huggingface/transformers';
import { getConfig } from '../config.js';

let configured = false;

export function configureTransformersEnv(): void {
  if (configured) {
    return;
  }
  const config = getConfig();
  env.cacheDir = config.MODELS_CACHE_DIR;
  env.allowRemoteModels = config.NODE_ENV !== 'production';
  configured = true;
}
