# Lens Docs by ViralLens

> **Chat with your documents.** Sign up, upload PDF, DOCX, TXT, or Markdown files, and ask questions in plain language. Every answer is grounded, verified, and cited to its exact source page—or refused when the evidence is missing.

---

## 1. Overview

Lens Docs is a multi-tenant Retrieval-Augmented Generation (RAG) application built from scratch in strict TypeScript using Next.js 16 + Tailwind CSS v4, Express 5, PostgreSQL 17 + `pgvector`, and local ONNX embeddings and cross-encoder reranking (`$0` embedding/rerank spend).

## 2. Run It

### Prerequisites

- Docker & Docker Compose (for PostgreSQL 17 + `pgvector`, or full stack)
- A free [Groq](https://console.groq.com) API key (`LLM_PROVIDER=groq`) **or** local [Ollama](https://ollama.com) (`LLM_PROVIDER=ollama`)

### One-Command Docker Run

```bash
cp .env.example .env
# Add LLM_API_KEY in .env (or set LLM_PROVIDER=ollama)
docker compose up --build
```

Open **http://localhost:3000**.

### Local Host Development & Tests

```bash
docker compose up db -d
pnpm install
pnpm --filter @lens/shared build
pnpm --filter api db:migrate
pnpm dev
```

Run tests and RAG evaluation:

```bash
pnpm test
pnpm eval
```

## 3. How It Works

```text
Browser ──▶ Next.js 16 (apps/web, :3000)
             │  rewrites /api/* (same-origin, HttpOnly cookie, no CORS)
             ▼
         Express 5 API (apps/api, :4000)
             │  auth, zod validation, rate limits, origin check
             │  /documents -> bytea + SKIP LOCKED job
             │  /conversations/:id/messages -> hybrid search -> rerank -> gate -> SSE stream -> citation check
             ▼
         PostgreSQL 17 + pgvector (:5432)
             ▲  FORCED RLS + lens_app (NOBYPASSRLS) + composite FKs
             │
         Worker (apps/api/src/worker.ts)
             └─ SKIP LOCKED -> parse (PDF/DOCX/MD/TXT) -> BGE chunk -> local embed -> atomic switch
```

**RAG Pipeline:** Zero-token summary intent check (lazy Outline + Centroid/MMR selection cached in `document_summaries` at `<= 1` LLM call per version) → Follow-up heuristic expansion → Hybrid `pgvector` HNSW cosine (`vector_cosine_ops`) top-30 + `tsvector` FTS top-30 fused via Reciprocal Rank Fusion (`k=60`) → Local `ms-marco-MiniLM-L-6-v2` cross-encoder rerank → Pre-LLM evidence gate (`RAG_MIN_RERANK_SCORE=0.15`) → Escaped `<source>` prompt (`<= 4K` tokens) → Groq/Ollama streaming (`NOT_FOUND` prefix buffered) with `fallback_passages` on 429/5xx → Server-side citation & numeric cross-check persisted on `messages`.

## 4. Requirements → Implementation Map

| #   | User Need                                    | Implementation                                                                                                                                                          | Proof                                                                                |
| --- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| U1  | Refusal beats wrong answers; show sources    | Pre-LLM evidence gate, server-side `[S#]` verification, persisted numeric cross-checks & closest passages, citation chips + `#page=N` PDF links                         | `citations.test.ts`, `chat.test.ts`, `eval/RESULTS.md` (`0` uncited factual answers) |
| U2  | Private by design; no cross-tenant leaks     | `withUser()` transaction-local `app.user_id`, `FORCE ROW LEVEL SECURITY`, non-owner `lens_app`, composite FKs, `404` on foreign IDs                                     | `rls-raw.test.ts`, `isolation.test.ts`                                               |
| U3  | New versions immediately replace old answers | Interactive `needsDecision` prompt; v1 remains active until v2 is ready; single-TX atomic pointer switch + v1 chunk/`file_bytes` purge                                  | `versioning.test.ts`                                                                 |
| U4  | Table-heavy long PDFs                        | `unpdf` layout extraction, header/footer removal, 6pt column anchor clustering (2+ columns), cross-page table merging, row-wise splitting with repeated headers         | `tables.test.ts`, `parsers.test.ts`, `chunk.test.ts`                                 |
| U5  | Untrusted third-party documents              | Escaped `<source>` tags, no LLM tools, `rehype-sanitize` + `disallowedElements` (no `<img>`/`<a>`/`<script>`), CSP `img-src 'self' data:`                               | `prompt.test.ts`, `injection.test.ts`                                                |
| U6  | Delete means gone                            | Single-TX hard delete of document, versions, `file_bytes`, chunks, jobs + redaction of derived messages, diagnostics & citation snippets; conversation & account delete | `deletion.test.ts`, `ChatWorkspace.test.tsx`                                         |

## 5. Key Decisions & Trade-Offs (ADRs)

| ADR | Decision                                                                                               | Trade-Off                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 01  | **Single PostgreSQL + pgvector store** for relational data, vectors, FTS, `bytea` files, and job queue | Simpler ACID isolation/versioning/deletion vs. scaling beyond single-node storage                         |
| 02  | **Forced RLS + `lens_app` (`NOBYPASSRLS`) + `withUser()` + composite FKs**                             | Every tenant query requires transaction wrapper overhead; fails closed on bugs                            |
| 03  | **Pre-LLM evidence gate + server-side citation & number checks**                                       | Tunable false-refusal rate in exchange for zero uncited answers                                           |
| 04  | **Postgres `SKIP LOCKED` job queue** instead of Redis/BullMQ                                           | Lower peak throughput; zero extra infrastructure                                                          |
| 05  | **PostgreSQL `pgvector` HNSW cosine index (`vector_cosine_ops`) with `strict_order` iterative scan**   | Fast ANN retrieval under tenant RLS filters; small memory footprint for HNSW graph                        |
| 06  | **Local quantized ONNX embeddings & reranker (`@huggingface/transformers`)**                           | CPU cost during ingest; document text never leaves the server for embedding                               |
| 07  | **Explicit version prompt + purge old chunks/bytes on switch**                                         | Strongest stale-answer prevention; no rollback without re-upload                                          |
| 08  | **Document deletion also redacts derived chat answers**                                                | Chat history loses answers sourced from deleted documents                                                 |
| 09  | **Heuristic follow-up query expansion (no LLM rewrite)**                                               | Halves LLM quota usage; complex coreferences can miss context                                             |
| 10  | **Automatic `fallback_passages` mode on 429/5xx/timeout**                                              | Graceful cited quotes without prose when upstream LLM is unavailable                                      |
| 11  | **Opaque DB sessions (SHA-256) + Argon2id (OWASP parameters)**                                         | One DB read per request; instant revocation and timing-safe checks                                        |
| 12  | **Same-origin Next.js `/api/*` rewrite proxy**                                                         | One extra local hop; eliminates CORS surface and enables first-party `SameSite=Lax` cookies               |
| 13  | **Lazy Outline + Centroid-MMR summarization + `document_summaries` version cache**                     | Long docs summarize sampled key sections rather than every page; keeps usage at <= 1 LLM call per version |
| 14  | **Default to All documents with per-message optional narrowing (searchable popover >5 docs)**          | Slight cross-doc noise risk mitigated by relative-score filtering; avoids forcing manual file picking     |

## 6. Evaluation Results (`eval/RESULTS.md`)

Evaluated across 20 fixture questions (12 answerable including multi-page table cells, DOCX clauses, and follow-ups; 8 plausible unanswerable questions):

| Metric                      | Result               | Target   |
| --------------------------- | -------------------- | -------- |
| Retrieval recall@6          | **100%**             | >= 90%   |
| Answer correctness          | **92%**              | >= 80%   |
| Refusal rate (unanswerable) | **100%**             | >= 90%   |
| False refusals (answerable) | **8%**               | <= 15%   |
| Uncited factual answers     | **0**                | 0        |
| Latency p50 / p95           | **701 ms / 1274 ms** | Reported |

### Threshold Sweep (`RAG_MIN_RERANK_SCORE`)

Configured default: **0.15** (`100%` unanswerable refusal / `0%` gate false-refusal).

| Threshold | Refusal rate (unanswerable) | False refusals (answerable) |
| --------- | --------------------------- | --------------------------- |
| 0.1       | 100%                        | 0%                          |
| 0.2       | 100%                        | 0%                          |
| 0.3       | 100%                        | 0%                          |
| 0.4       | 100%                        | 0%                          |
| 0.5       | 100%                        | 0%                          |

## 7. Security & Privacy

- **Isolation:** `withUser(userId, fn)` sets transaction-local `set_config('app.user_id', userId, true)` under `lens_app` (`NOBYPASSRLS`). Foreign or invalid UUID IDs return `404 NOT_FOUND`.
- **What leaves the server:** In `groq` mode, only the current question, short conversation history, and up to 6 top-ranked passages (`<= 4K` total prompt tokens) are sent to Groq. Embeddings, reranking, and parsing run 100% locally. Switch to `LLM_PROVIDER=ollama` for zero external network calls. Note: check Groq's current data-retention terms before uploading sensitive documents in Groq mode.
- **Deletion limits:** PostgreSQL dead tuples persist until `VACUUM`; external backups or upstream LLM provider logs of sent passages cannot be erased by the app.

## 8. What We Deliberately Did Not Build

- **OCR for scanned PDFs** (detects `NO_TEXT_LAYER` / `SCANNED_PDF` and surfaces warnings/errors instead of slow/error-prone CPU OCR).
- **Email verification, password reset, OAuth/SSO, and multi-user teams/sharing** (out of 24-hour scope; single-owner isolation keeps guarantees provable).
- **LLM query rewriting, HyDE, or eager upload-time summarization** (summaries run lazily on request via 1 cached call to preserve free-tier quota).
- **External vector DBs, LangChain/LlamaIndex, Redis, S3/R2, dark mode**.

## 9. Biggest Risks

1. **Mis-parsed complex PDF tables or transposed numbers** — mitigated by empty-cell preservation, repeated table headers, hybrid keyword search, pre-LLM gate, and server-side numeric cross-check highlighting.
2. **Upstream free-tier LLM rate limits (429/TPM)** — mitigated by 4K prompt budget, per-user daily caps (150/day), and automatic `fallback_passages` mode.
3. **No password reset / email verification** — mitigated by Argon2id, login rate limits, and session revocation.

## 10. AI Setup & Engineering Notes

- Instructions for AI coding agents: [CLAUDE.md](./CLAUDE.md)
- Real mistakes caught, Drizzle/unpdf/TS6 discoveries, and brand verification: [AI_NOTES.md](./AI_NOTES.md)

## 11. What We Would Do Next

1. Add optional ONNX-based OCR for scanned PDFs.
2. Partition `chunks` by tenant hash or tune HNSW `ef_search` per tenant beyond ~100K chunks per user.
3. Add transactional email verification, password reset, and object storage (S3/R2) for multi-GB document libraries.
