# Changelog

All notable changes to **Lens Docs** are documented in this file.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and is automatically maintained by [Release Please](https://github.com/googleapis/release-please) using [Conventional Commits](https://www.conventionalcommits.org/).

## [1.0.0] - 2026-12-12

### Features

- Multi-tenant authentication with Argon2id password hashing, `httpOnly` session cookies, and Postgres Row-Level Security (`lens_app`).
- Asynchronous ingestion pipeline for PDF, DOCX, TXT, and CSV documents with local ONNX embeddings (`Xenova/bge-small-en-v1.5`).
- Hybrid retrieval combining `pgvector` HNSW vector search and Postgres full-text search with local cross-encoder reranking (`Xenova/ms-marco-MiniLM-L-6-v2`).
- Citation-verified RAG answers via Groq with automatic refusal on weak evidence.
- Embedded ingestion worker mode (`RUN_EMBEDDED_WORKER=true`), `PORT` support, and lightweight `GET /ping` endpoint for free-tier cloud hosting.
- Production deployment across Vercel (Next.js 16), Render (Express 5 + Docker), and Neon (PostgreSQL 17 + `pgvector`).
