import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const requireFromApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const transformersEntry = requireFromApi.resolve('@huggingface/transformers');
const {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  env,
  pipeline,
} = await import(pathToFileURL(transformersEntry).href);

const cacheDir =
  process.env.MODELS_CACHE_DIR || path.join(os.homedir(), '.cache', 'lens-models');
const embedModel = process.env.EMBED_MODEL || 'Xenova/bge-small-en-v1.5';
const rerankModel = process.env.RERANK_MODEL || 'Xenova/ms-marco-MiniLM-L-6-v2';

await mkdir(cacheDir, { recursive: true });
env.cacheDir = cacheDir;
env.allowRemoteModels = true;

console.log(`Downloading ${embedModel} into ${cacheDir}...`);
await AutoTokenizer.from_pretrained(embedModel);
await pipeline('feature-extraction', embedModel, { dtype: 'q8' });

console.log(`Downloading ${rerankModel} into ${cacheDir}...`);
await AutoTokenizer.from_pretrained(rerankModel);
await AutoModelForSequenceClassification.from_pretrained(rerankModel, { dtype: 'q8' });

console.log('All models downloaded and cached successfully.');
