# Lens Docs by ViralLens

> **Chat with your documents.** Sign up, upload PDF, DOCX, TXT or Markdown files, and ask questions in plain language. Every answer is grounded in your documents and cited to its exact source page. If the documents don't contain the answer, Lens Docs says so instead of guessing.

**Live app:** https://chat-with-your-document-viraldocs.vercel.app

---

## Contents

1. [Overview](#1-overview)
2. [Use the live app](#2-use-the-live-app)
3. [Run it locally](#3-run-it-locally)
4. [How to use Lens Docs](#4-how-to-use-lens-docs)
5. [How it works (data flow)](#5-how-it-works-data-flow)
6. [User needs → implementation](#6-user-needs--implementation)
7. [Key decisions, why, and trade-offs](#7-key-decisions-why-and-trade-offs)
8. [Evaluation results](#8-evaluation-results)
9. [Security and privacy](#9-security-and-privacy)
10. [What we deliberately did not build, and why](#10-what-we-deliberately-did-not-build-and-why)
11. [Biggest risks](#11-biggest-risks)
12. [AI setup and where the AI was wrong](#12-ai-setup-and-where-the-ai-was-wrong)
13. [What we would do next](#13-what-we-would-do-next)

---

## 1. Overview

Lens Docs is a multi-tenant Retrieval-Augmented Generation (RAG) app, built from scratch in strict TypeScript:

| Layer                  | Technology                                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend               | Next.js 16, React 19, Tailwind CSS v4                                                                                                                                                 |
| Backend                | Express 5 API + background ingestion worker                                                                                                                                           |
| Database               | PostgreSQL 17 + `pgvector` (relational data, vectors, full-text search, files and job queue in one store)                                                                             |
| Embeddings & reranking | Local quantized ONNX models via `@huggingface/transformers` (`bge-small-en-v1.5`, `ms-marco-MiniLM-L-6-v2`), so embedding and reranking cost $0 and document text stays on the server |
| Answer generation      | Groq (`openai/gpt-oss-120b`) or a local Ollama model                                                                                                                                  |

No LangChain, LlamaIndex or ready-made "chat with your docs" template is used.

---

## 2. Use the live app

Open **https://chat-with-your-document-viraldocs.vercel.app** and click **Get started** to create an account. No install needed.

**Deployment:**

- **Web (Next.js)** is on **Vercel**. The browser only ever talks to the Vercel domain: `/api/*` is rewritten to the API, so cookies are first-party and no CORS is needed.
- **API + worker (Express)** run as one service on **Render's free tier**, with `RUN_EMBEDDED_WORKER=true` so the ingestion worker runs inside the API process.
- **Database** is PostgreSQL 17 + `pgvector`.

> **First request may be slow.** The free Render instance sleeps when idle, and the embedding and reranking models load on first use. The first upload or question after a quiet period can take noticeably longer than usual; later requests are fast.

Health check: `GET /api/health` returns `{"ok":true,"db":true,...}`.

---

## 3. Run it locally

### Prerequisites

- **Docker & Docker Compose**
- An LLM provider, either:
  - a free [Groq](https://console.groq.com) API key (`LLM_PROVIDER=groq`), **or**
  - local [Ollama](https://ollama.com) (`LLM_PROVIDER=ollama`) for zero external calls
- For host development only: **Node 24** (see `.nvmrc`) and **pnpm 10**

### Option A: one command (recommended)

```bash
git clone https://github.com/ADI-2707/Chat-With-Your-Document.git
cd Chat-With-Your-Document
cp .env.example .env
# Edit .env: set LLM_API_KEY (Groq), or set LLM_PROVIDER=ollama
docker compose up --build
```

Open **http://localhost:3000**.

Compose starts everything in order: `db` (Postgres + pgvector) → `migrate` (runs migrations, then exits) → `api` + `worker` → `web`.

### Option B: host development (hot reload)

```bash
docker compose up db -d
pnpm install
pnpm --filter @lens/shared build
pnpm --filter api db:migrate
pnpm dev            # web :3000, api :4000, worker
```

### Tests and evaluation

```bash
pnpm lint && pnpm typecheck && pnpm test   # unit + integration tests
pnpm fixtures                              # generate eval fixture documents
pnpm eval                                  # RAG evaluation → eval/RESULTS.md
```

If `LLM_API_KEY` is empty, `pnpm eval` still runs real retrieval, reranking, gating and citation checks, using fallback passages instead of an LLM answer. That way CI runs at $0.

### Key environment variables

| Variable               | Purpose                                                                   | Default               |
| ---------------------- | ------------------------------------------------------------------------- | --------------------- |
| `LLM_PROVIDER`         | `groq` or `ollama`                                                        | `groq`                |
| `LLM_API_KEY`          | Groq API key (never committed)                                            | empty                 |
| `LLM_MODEL`            | Answer model                                                              | `openai/gpt-oss-120b` |
| `RAG_CANDIDATES`       | Candidates from each search (vector and keyword)                          | `30`                  |
| `RAG_TOP_K`            | Passages sent to the LLM after reranking                                  | `6`                   |
| `RAG_MIN_RERANK_SCORE` | Evidence gate: below this, refuse without calling the LLM                 | `0.15`                |
| `RUN_EMBEDDED_WORKER`  | Run the worker inside the API process (single-service hosting)            | `false`               |
| `COOKIE_SECURE`        | Set `true` behind HTTPS in production                                     | `false`               |
| `IP_PEPPER`            | Secret used to hash IPs for rate limiting; **set your own in production** | dev value             |

Secrets live only in `.env`, which is git-ignored. The pre-commit hook runs `gitleaks` on staged changes (when gitleaks is installed) to catch accidental secret commits.

---

## 4. How to use Lens Docs

1. **Sign up.** Create an account with your name, email and a password of 10–128 characters.
2. **Upload documents.** In **Library**, upload PDF, DOCX, TXT or MD files (up to 15 MB and 300 pages each; 50 documents / 100 MB per account). Each file shows its status as it moves through _Queued → Processing → Ready_. Scanned PDFs without a text layer are flagged instead of silently giving empty answers.
3. **Ask a question.** Open **Chat**, start a conversation and type your question. By default it searches **all your documents**; use the document picker to narrow a question to specific files.
4. **Check the source.** Each answer carries citation chips like `[S1]`. Click one to see the exact passage and open the original PDF at that page. Numbers in the answer are cross-checked against the cited text.
5. **Get an honest "not found".** If your documents don't support an answer, Lens Docs says so and shows the closest passages it found, so you can judge for yourself.
6. **Ask for a summary.** Questions like "summarize this document" produce a whole-document summary, cached per version.
7. **Upload a newer version.** Upload a file with the same name and Lens Docs asks whether it is a **new version** or a **separate document**. If it's a new version, the old one keeps answering until the new one is fully processed. Then the switch happens in one step and the old version's text and file are deleted, so answers never come from an outdated copy. Uploading an identical file twice is rejected.
8. **Delete.** Deleting a document removes its file, all versions, chunks and jobs, and redacts chat answers that were built from it. You can also delete conversations, or your whole account in **Settings**.
9. **Settings.** Change your password, sign out of all sessions, switch theme (light, dark, window) or delete your account.

---

## 5. How it works (data flow)

### Ingestion: from upload to searchable chunks

```mermaid
flowchart TD
    U([User uploads PDF / DOCX / MD / TXT]) --> WEB[Next.js web<br/>Vercel]
    WEB -->|same-origin /api/documents| API[Express API<br/>validate type, size & duplicates]
    API -->|one transaction| DB1[(PostgreSQL<br/>file bytes + job queue)]

    subgraph W ["Background worker (SKIP LOCKED)"]
        direction LR
        P[Parse<br/>layout, tables,<br/>headers/footers] --> C[Chunk<br/>row-wise table splits<br/>with repeated headers] --> E[Embed locally<br/>bge-small ONNX]
    end

    DB1 -->|claim job| P
    E -->|one transaction:<br/>atomic switch + purge old version| DB2[(PostgreSQL + pgvector<br/>chunks, vectors & FTS<br/>Forced RLS per user)]
```

### Question answering: from question to cited answer

```mermaid
flowchart TD
    Q([User question]) --> API[Express API<br/>auth · zod · rate limits]
    API --> INT{Summary<br/>request?}

    INT -->|yes| SUM[Cached per-version summary<br/>≤ 1 LLM call per version]
    INT -->|no| EXP[Follow-up expansion<br/>heuristic, no LLM]

    EXP --> HY[Hybrid search<br/>pgvector HNSW top-30 + FTS top-30]
    HY --> RRF[Reciprocal Rank Fusion<br/>k = 60]
    RRF --> RR[Cross-encoder rerank<br/>MiniLM ONNX]
    RR --> G{Best score ≥ 0.15?}

    G -->|no| NF[NOT_FOUND refusal<br/>show closest passages, no LLM call]
    G -->|yes| PR[Build prompt<br/>top 6 passages in escaped source tags]
    PR --> LLM[Groq or Ollama<br/>streamed answer]

    LLM -->|429 / 5xx / timeout| FB[Fallback<br/>cited passages only]
    LLM -->|ok| V[Server-side verification<br/>every claim cites S# · numbers checked]

    V --> DB[(PostgreSQL<br/>persist answer, citations & diagnostics)]

    SUM --> OUT([SSE stream to Next.js web])
    NF --> OUT
    FB --> OUT
    V --> OUT
```

### Components

```text
Browser ──▶ Next.js 16 (apps/web, :3000)
             │  rewrites /api/* → API (same-origin, HttpOnly cookie, no CORS)
             ▼
         Express 5 API (apps/api, :4000)
             │  auth · zod validation · rate limits · origin check · SSE streaming
             ▼
         PostgreSQL 17 + pgvector (:5432)
             ▲  FORCED RLS · lens_app role (NOBYPASSRLS) · composite FKs
             │
         Worker (apps/api/src/worker.ts; separate process, or embedded in the API on Render)
```

---

## 6. User needs → implementation

| #   | What users told us                                                                       | How Lens Docs handles it                                                                                                                                                                                                                   | Proof                                                                                      |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| U1  | "A wrong answer is worse than no answer, and I need to see where each answer came from." | Evidence gate before the LLM, server-side `[S#]` citation verification, numeric cross-checks, closest passages on refusal, citation chips that open the PDF at `#page=N`                                                                   | `citations.test.ts`, `chat.test.ts`, `gate.test.ts`, `eval/RESULTS.md` (0 uncited answers) |
| U2  | "My documents are private. Nobody else should ever see them."                            | Every query runs in `withUser()` with a transaction-local `app.user_id`, `FORCE ROW LEVEL SECURITY`, non-owner `lens_app` role, composite foreign keys, `404` for other users' IDs                                                         | `rls-raw.test.ts`, `isolation.test.ts`                                                     |
| U3  | "I can't have answers coming from the old one."                                          | Same-name upload asks "new version or separate document"; old version answers until the new one is ready; single-transaction pointer switch, then old chunks and bytes are purged                                                          | `versioning.test.ts`                                                                       |
| U4  | "My files are long PDFs full of tables."                                                 | Layout-aware `unpdf` extraction, header/footer removal, column clustering, tables merged across pages, row-wise chunks that repeat the table header                                                                                        | `tables.test.ts`, `parsers.test.ts`, `chunk.test.ts`                                       |
| U5  | "Half my documents were written by other people."                                        | Document text is treated as untrusted: wrapped in escaped `<source>` tags, the LLM has no tools, model output is sanitized (`rehype-sanitize`; images, iframes and scripts removed; links shown as plain text), CSP `img-src 'self' data:` | `prompt.test.ts`, `injection.test.ts`                                                      |
| U6  | "When I delete something, I expect it to be gone."                                       | Single-transaction hard delete of the document, versions, file bytes, chunks and jobs, plus redaction of chat answers and citations built from it; conversation and account deletion                                                       | `deletion.test.ts`, `ChatWorkspace.test.tsx`                                               |

---

## 7. Key decisions, why, and trade-offs

| ADR | Decision                                                                                          | Why                                                                                                                                                                                                | Trade-off                                                                                  |
| --- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 01  | **One PostgreSQL + pgvector store** for users, files, vectors, full-text search and the job queue | Versioning and deletion must be all-or-nothing (U3, U6). With one database, a single transaction can switch versions or delete a document across files, chunks and vectors, leaving nothing behind | Harder to scale beyond one database node                                                   |
| 02  | **Forced RLS + `lens_app` role (`NOBYPASSRLS`) + `withUser()` + composite FKs**                   | Privacy (U2) shouldn't depend on every query remembering a `WHERE user_id = …`. The database itself blocks cross-user reads, so a missed filter fails closed                                       | Every query needs a transaction wrapper                                                    |
| 03  | **Evidence gate before the LLM + server-side citation and number checks**                         | "A wrong answer is worse than no answer" (U1). If retrieval found nothing strong, the LLM never gets the chance to make something up; if it answers, every claim must cite a real passage          | Some valid questions get refused (8% in our eval); the threshold is tunable                |
| 04  | **Postgres `SKIP LOCKED` job queue** instead of Redis/BullMQ                                      | One less service to deploy and keep alive on a free tier, and jobs live in the same transactions as the documents they process                                                                     | Lower peak throughput than a dedicated queue                                               |
| 05  | **pgvector HNSW index with cosine distance**                                                      | Fast nearest-neighbour search without a separate vector database (see ADR 01)                                                                                                                      | HNSW with a per-user filter can return fewer results as the shared table grows (see Risks) |
| 06  | **Local ONNX embeddings and reranker**                                                            | Document text never leaves the server for embedding (U2), and embedding/reranking costs $0                                                                                                         | Uses server CPU during ingestion; slower first load on cold start                          |
| 07  | **Ask the user on same-name upload; purge the old version on switch**                             | "I can't have answers coming from the old one" (U3). Guessing silently could merge two unrelated files, so the user confirms; purging means stale text can't be retrieved at all                   | No rollback to the old version without re-uploading it                                     |
| 08  | **Deleting a document also redacts chat answers built from it**                                   | "When I delete something, I expect it to be gone" (U6). An answer quoting a deleted document still contains its content                                                                            | Chat history loses those answers                                                           |
| 09  | **Heuristic follow-up expansion, no LLM query rewrite**                                           | Halves LLM calls per question and keeps the free-tier quota for answers                                                                                                                            | Complex references ("the second one he mentioned") can miss context                        |
| 10  | **Automatic fallback to cited passages on LLM 429/5xx/timeout**                                   | Users still get the exact sources instead of an error when the free-tier LLM is rate-limited                                                                                                       | No written answer in that case, only passages                                              |
| 11  | **Opaque database sessions (SHA-256) + Argon2id passwords (OWASP parameters)**                    | Sessions can be revoked instantly ("sign out everywhere", password change), and password hashing follows current guidance                                                                          | One database read per request                                                              |
| 12  | **Same-origin `/api/*` rewrite through Next.js**                                                  | Removes CORS entirely and allows first-party `SameSite=Lax` HttpOnly cookies                                                                                                                       | One extra network hop                                                                      |
| 13  | **Lazy, cached whole-document summaries** (outline + centroid/MMR sampling)                       | "Summarize this" is a common question that top-6 retrieval answers badly. Caching per version keeps it at most 1 LLM call                                                                          | Very long documents are summarized from sampled sections, not every page                   |
| 14  | **Search all documents by default, with optional per-question narrowing**                         | Users often don't know which file holds the answer; forcing a file choice adds friction                                                                                                            | Slight cross-document noise, reduced by relative-score filtering                           |
| 15  | **Groq `gpt-oss-120b` as the default LLM, Ollama as an alternative**                              | Free tier, fast streaming, strong instruction-following for citation formats. Ollama gives a fully offline option for sensitive documents                                                          | Groq mode sends the question and top passages to a third party (see Security)              |

---

## 8. Evaluation results

Source: `eval/RESULTS.md`. 20 fixture questions: 12 answerable (including multi-page table cells, DOCX clauses and follow-ups) and 8 plausible but unanswerable.

| Metric                      | Result               | Target   |
| --------------------------- | -------------------- | -------- |
| Retrieval recall@6          | **100%**             | ≥ 90%    |
| Answer correctness          | **92%**              | ≥ 80%    |
| Refusal rate (unanswerable) | **100%**             | ≥ 90%    |
| False refusals (answerable) | **8%**               | ≤ 15%    |
| Uncited factual answers     | **0**                | 0        |
| Latency p50 / p95           | **701 ms / 1274 ms** | Reported |

**Why the gate threshold is 0.15:** unanswerable questions scored 0.000–0.010 on the reranker, while paraphrased answerable questions scored 0.16 and above. 0.15 sits in that gap. (It started at 0.30, which refused valid paraphrased questions.)

### Threshold sweep (evidence gate only)

| Threshold | Refusal rate (unanswerable) | Gate false refusals (answerable) |
| --------- | --------------------------- | -------------------------------- |
| 0.1       | 100%                        | 0%                               |
| 0.2       | 100%                        | 0%                               |
| 0.3       | 100%                        | 0%                               |
| 0.4       | 100%                        | 0%                               |
| 0.5       | 100%                        | 0%                               |

> This sweep measures only the **evidence gate**. The 8% false-refusal rate above comes from one question (q07) that passed the gate with a 0.998 score but was refused by the LLM itself. The fixture set is small and synthetic, so real-world documents will need re-tuning.

---

## 9. Security and privacy

- **Isolation:** `withUser(userId, fn)` sets a transaction-local `app.user_id` under the `lens_app` role (`NOBYPASSRLS`); RLS is forced on every user table. Another user's or an invalid ID always returns `404`, never `403`, so it isn't even revealed that the resource exists.
- **Authentication:** Argon2id passwords, opaque HttpOnly session cookies, progressive lockouts on login, signup, password change and account deletion, origin checks on state-changing requests, rate limits (e.g. 15 questions/minute, 150/day per user).
- **Logging:** document text, chunks, questions, answers, prompts, filenames, raw emails and session tokens are never logged.
- **What leaves the server:** in `groq` mode, only the current question, a short conversation history and up to 6 top-ranked passages (≤ 4K prompt tokens) are sent to Groq. Parsing, embedding and reranking run locally. Use `LLM_PROVIDER=ollama` for zero external calls. Check Groq's current data-retention terms before uploading sensitive documents in Groq mode.
- **Deletion limits:** PostgreSQL keeps deleted rows on disk until `VACUUM`; database backups and the LLM provider's logs of sent passages can't be erased by the app.

---

## 10. What we deliberately did not build, and why

| Not built                                        | Why                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **OCR for scanned PDFs**                         | CPU OCR is slow and error-prone, especially on tables. A misread number is exactly the "wrong answer" users fear (U1). Scanned files are detected and flagged instead           |
| **Email verification and password reset**        | Both need a transactional email provider and domain setup, which didn't fit the 48-hour build. Risk is reduced by Argon2id, lockouts and session revocation                     |
| **OAuth/SSO and shared team workspaces**         | Sharing makes the privacy guarantee (U2) much harder to prove. Single-owner isolation keeps it simple and testable                                                              |
| **LLM query rewriting / HyDE**                   | Each adds an LLM call per question, doubling quota use on the free tier, for small gains on our eval (recall@6 is already 100%)                                                 |
| **Eager summaries at upload**                    | Most documents are never summarized; doing it lazily and caching it saves LLM calls                                                                                             |
| **External vector database (Pinecone, Qdrant…)** | Would split data across two systems, so versioning and deletion could no longer be one transaction (ADR 01), and per-user isolation would have to be re-implemented outside RLS |
| **LangChain / LlamaIndex**                       | The brief asked for RAG built from scratch, and owning each step makes the gate, citation checks and isolation easier to reason about and test                                  |
| **Redis**                                        | The Postgres job queue covers our load without another service (ADR 04)                                                                                                         |
| **S3 / R2 object storage**                       | Files are capped at 15 MB / 100 MB per user, so `bytea` in Postgres is fine and keeps file deletion in the same transaction                                                     |

---

## 11. Biggest risks

1. **Mis-parsed complex PDF tables or transposed numbers.** Reduced by preserving empty cells, repeating table headers, keyword search alongside vectors, the evidence gate and numeric cross-checks, but unusual layouts can still parse wrongly.
2. **Vector recall under per-user filtering at scale.** pgvector's HNSW search finds a fixed number of nearest neighbours first, then RLS filters them to the current user. As the shared `chunks` table grows, a user may get fewer vector matches than expected. Keyword search still contributes, but the fix is to enable pgvector iterative scan (`hnsw.iterative_scan`) or partition by tenant.
3. **Free-tier LLM rate limits (429).** Reduced by a 4K prompt budget, per-user daily caps and automatic fallback to cited passages.
4. **Free-tier hosting cold starts and memory.** The Render instance sleeps when idle, and loading ONNX models on a small instance can be slow or run out of memory with large uploads.
5. **Small evaluation set.** 20 synthetic questions can't represent every document type; the threshold and parser may need tuning on real documents.
6. **No password reset or email verification.** A forgotten password means a lost account, and email ownership isn't verified.

---

## 12. AI setup and where the AI was wrong

- **Instructions for AI coding agents:** [CLAUDE.md](./CLAUDE.md), covering the non-negotiables (strict TypeScript, all data access through `withUser`, `404` for other users' resources, no sensitive logging, untrusted document text, no answer without a verified citation) and the workflow.
- **Engineering notes:** [AI_NOTES.md](./AI_NOTES.md), with every AI mistake we caught, library surprises and the decisions the agent made where the plan was ambiguous.

### The one place the AI was wrong (featured)

**What:** Signing up with an email that already existed returned HTTP `500 INTERNAL` instead of `409 SIGNUP_FAILED`. The AI-written `isPgUniqueViolation` checked `err.code === '23505'`, but `drizzle-orm@0.45.4` wraps the Postgres error inside `err.cause` on a `DrizzleQueryError`, so the check never matched.

**How we caught it:** a failing assertion in `apps/api/test/auth.test.ts`: `expected 500 to be 409`.

**Fix:** commit `e8e995e` checks both `err.code` and `err.cause.code` in `apps/api/src/auth/routes.ts`.

---

## 13. What we would do next

1. Enable pgvector iterative scan and add a recall test with many tenants.
2. Optional ONNX-based OCR for scanned PDFs, clearly marked as lower confidence.
3. Email verification and password reset via a transactional email provider.
4. A larger, real-world evaluation set (contracts, policies, financial reports).
5. Object storage (S3/R2) and tenant partitioning for multi-GB libraries.
