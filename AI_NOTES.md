# AI_NOTES.md

## Where the AI was wrong (featured in README)

**What:** Duplicate email signup returned HTTP `500 INTERNAL` instead of HTTP `409 SIGNUP_FAILED` because `isPgUniqueViolation` checked `err.code === '23505'`, whereas `drizzle-orm@0.45.4` wraps the `pg.DatabaseError` inside `err.cause` on `DrizzleQueryError`.
**How I caught it:** Failing assertion in `apps/api/test/auth.test.ts` (`expected 500 to be 409`).
**Fix:** Commit `e8e995e` — unwrap both `err.code` and `err.cause.code` in `apps/api/src/auth/routes.ts`.

## Other corrections

- **unpdf proxy cleanup:** `unpdf@2.2.3` serverless `PDFDocumentProxy` does not expose `.destroy()`, causing `TypeError: pdf.destroy is not a function` in `apps/api/test/parsers.test.ts`. Fixed in commit `067607b` by probing `.destroy()` and `.cleanup()` safely.
- **express-rate-limit IPv6 key generator:** `express-rate-limit@8.7.6` emits `ERR_ERL_KEY_GEN_IPV6` when custom `keyGenerator` reads `req.ip` directly. Fixed in commit `e8e995e` by wrapping with `ipKeyGenerator` and switching to named `rateLimit` imports.
- **TypeScript 6 defaults:** TS `6.0.3` defaults `types` to `[]` unless `"types": ["node"]` is set in `tsconfig.json`, and `isolatedModules: true` rejects ambient `const enum Algorithm` from `@node-rs/argon2`. Fixed by adding `"types": ["node"]` and passing numeric `algorithm: 2` (`Argon2id`) in `apps/api/src/auth/passwords.ts`.
- **pnpm native build scripts:** `pnpm@10.34.10` ignores postinstall scripts by default (`esbuild`, `onnxruntime-node`, `protobufjs`, `sharp`). Added `pnpm.onlyBuiltDependencies` in root `package.json`.
- **Tailwind CSS v4 CSS-variable shorthand:** Tailwind v3 arbitrary syntax `bg-[--color-hero]` compiles in Tailwind v4 to `background-color: --color-hero` (missing `var(...)`), leaving surfaces transparent. Fixed by migrating all `[--token]` classes to Tailwind v4 parenthesis shorthand `(--token)` across `apps/web`, verified in compiled CSS output, and adding dev-only `'unsafe-eval'` to CSP plus `apps/web/app/icon.svg`.
- **Drizzle raw SQL array parameter binding:** Passing a JS `string[]` into `sql\`... = ANY(${scope}::uuid[])\``causes`pg`error`22P02: malformed array literal`because Drizzle binds the parameter without`{...}`Postgres array formatting. Fixed in`apps/api/src/rag/retrieve.ts`using`IN (${sql.join(scope.map(...), sql`, `)})`and added scoped`documentIds`coverage in`apps/api/test/chat.test.ts`.
- **Groq `gpt-oss-120b` fullwidth citation brackets & UI state merge:** `openai/gpt-oss-120b` emitted fullwidth lenticular brackets (`【S1】`) instead of ASCII `[S1]`, causing `verifyGeneratedAnswer` to strip/miss citations and downgrade valid answers to `not_found`; additionally, `ChatWorkspace.tsx` overwrote transient `closestPassages` on query invalidation. Normalized `【S#】` and comma-separated `[S1, S2]` markers in `apps/api/src/rag/citations.ts`, preserved `closestPassages`/`unverifiedSentences` across refetches in `ChatWorkspace.tsx`, and tuned `RAG_MIN_RERANK_SCORE` from `0.30` to `0.15` based on eval margin (`0.000–0.010` unanswerable vs `0.16+` paraphrased queries).

## Decisions the agent made where the plan was ambiguous

- **Docker Compose Postgres port binding:** Bound `127.0.0.1:5432:5432` in `docker-compose.yml` and added service-DNS `DATABASE_URL_*` overrides for `migrate`, `api`, and `worker` so a single `.env` supports both `docker compose up db -d && pnpm dev` on the host and full `docker compose up --build`.
- **Permanent ingestion error short-circuit:** Deterministic file errors (`PDF_ENCRYPTED`, `PDF_CORRUPT`, `TOO_MANY_PAGES`, `SCANNED_PDF`, `EMPTY_DOCUMENT`) fail immediately on attempt 1 rather than retrying 3 times with backoff.
- **Zero-comment enforcement & strict `any` ban:** Disallowed `any` via `@typescript-eslint/no-explicit-any: error` so no explanatory suppression comments are required anywhere in the repository.
- **Offline eval fallback path:** When `LLM_API_KEY` is empty in `eval/run.ts`, evaluation runs real retrieval, cross-encoder reranking, evidence gating, and citation verification using `fallback_passages` so CI and offline verification run deterministically at `$0` spend.
- **Lazy version-cached whole-document summarization:** Added deterministic `detectSummaryIntent` + two-path local source selection (`full` `<= 3,200` tokens or `sampled` section-bucketed Centroid/MMR over existing BGE embeddings) cached per `version_id` in `document_summaries` (Forced RLS + cascade/supersede purge) instead of multi-call map-reduce, keeping every summary to at most 1 free-tier Groq call.

## Brand verification

- **Logo blue:** `#0000FF` (inspected directly from `https://virallens.com/logos/virallens-56-blue.svg`). Contrast ratio of `#FFFFFF` on `#0000FF` is `8.59:1` (exceeds WCAG AA `4.5:1`).
- **Heading font:** `Be Vietnam Pro` paired with `Inter` on `virallens.com`, loaded via `next/font/google` (`Be_Vietnam_Pro`) for `--font-display`, paired with self-hosted `GeistSans` and `GeistMono` for UI body and citation metadata.
