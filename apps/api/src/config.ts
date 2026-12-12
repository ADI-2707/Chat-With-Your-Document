import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const envCandidates = [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')];
for (const envPath of envCandidates) {
  if (process.env.NODE_ENV !== 'production' && existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  PORT: z.coerce.number().int().positive().optional(),
  RUN_EMBEDDED_WORKER: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  DATABASE_URL_APP: z.string().min(1),
  DATABASE_URL_OWNER: z.string().optional(),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  IP_PEPPER: z.string().min(1).default('lens-dev-ip-pepper'),
  LLM_PROVIDER: z.enum(['groq', 'ollama']).default('groq'),
  LLM_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'),
  LLM_API_KEY: z.string().default(''),
  LLM_MODEL: z.string().min(1).default('openai/gpt-oss-120b'),
  LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(2048),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  MODELS_CACHE_DIR: z.string().min(1).default('/models'),
  EMBED_MODEL: z.string().min(1).default('Xenova/bge-small-en-v1.5'),
  RERANK_MODEL: z.string().min(1).default('Xenova/ms-marco-MiniLM-L-6-v2'),
  RAG_CANDIDATES: z.coerce.number().int().positive().default(30),
  RAG_TOP_K: z.coerce.number().int().positive().default(6),
  RAG_MIN_RERANK_SCORE: z.coerce.number().min(0).max(1).default(0.15),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cachedConfig) {
    return cachedConfig;
  }
  const parsed = ConfigSchema.safeParse(process.env);
  if (!parsed.success) {
    const invalidKeys = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    console.error(`Invalid environment configuration for keys: ${invalidKeys}`);
    process.exit(1);
  }
  cachedConfig = parsed.data;
  return cachedConfig;
}

export function resetConfigForTests(): void {
  cachedConfig = null;
}
