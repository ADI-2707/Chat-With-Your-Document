# CLAUDE.md: Lens Docs

You are building Lens Docs across `packages/shared`, `apps/api`, and `apps/web` per the architecture and ADRs in `README.md`.

## Non-negotiables

- TypeScript only (`strict: true`, zero `any`). Strictly no comments in source, config, SQL, or script files.
- Exact pinned versions from §3. No new dependencies without an ADR entry.
- All user-data database reads and writes go through `withUser(userId, fn)`; never query user tables from the bare pool.
- Foreign or missing resources always return `404 NOT_FOUND`. Never return `403` for another user's resource.
- Never log document text, chunk content, questions, answers, prompts, filenames, raw emails, or session tokens.
- Document text is untrusted input: keep inside `<source>` tags, escape `<source`/`</source`, and never render `<img>`, `<a>`, or raw HTML from model output.
- No answer without a verified citation; weak evidence is refused (`NOT_FOUND`) before calling the LLM.
- Express 5 syntax (async errors forwarded automatically, named wildcards). Next.js 16 conventions (`proxy.ts`, async route `params`).

## Workflow

- Small Conventional Commits. Run `pnpm lint && pnpm typecheck && pnpm test` before committing.
- When a detail is ambiguous, pick the safer, simpler option and log it in `AI_NOTES.md`.
- Inspect `node_modules` type definitions before guessing unfamiliar library APIs.

## Commands

`pnpm dev` | `pnpm test` | `pnpm eval` | `pnpm fixtures` | `docker compose up --build`
