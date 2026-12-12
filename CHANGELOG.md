# Changelog

All notable changes to **Lens Docs** are documented in this file.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and is automatically maintained by [Release Please](https://github.com/googleapis/release-please) using [Conventional Commits](https://www.conventionalcommits.org/).

## [1.1.3](https://github.com/ADI-2707/Chat-With-Your-Document/compare/v1.1.2...v1.1.3) (2026-12-12)


### Bug Fixes

* **shared:** sync APP_VERSION with release version via Release Please ([81f04e5](https://github.com/ADI-2707/Chat-With-Your-Document/commit/81f04e5647db6a0063e0bb998fa6b982aa282751))

## [1.1.2](https://github.com/ADI-2707/Chat-With-Your-Document/compare/v1.1.1...v1.1.2) (2026-12-12)


### Bug Fixes

* **api:** rerank raw chunk content instead of embedText header ([24798d6](https://github.com/ADI-2707/Chat-With-Your-Document/commit/24798d60add9084264264edf1dd9c69de775ea76))

## [1.1.1](https://github.com/ADI-2707/Chat-With-Your-Document/compare/v1.1.0...v1.1.1) (2026-12-12)


### Bug Fixes

* **web:** prevent 404 refetch after deleting a conversation ([f84c794](https://github.com/ADI-2707/Chat-With-Your-Document/commit/f84c79435d865341e8a22d72731345ffb84603c3))

## [1.1.0](https://github.com/ADI-2707/Chat-With-Your-Document/compare/v1.0.0...v1.1.0) (2026-12-12)


### Features

* add lazy version-cached document summarization, UI entry points, and test coverage ([01ef94a](https://github.com/ADI-2707/Chat-With-Your-Document/commit/01ef94ae345ee4c13bfbf87f1c562c2340e59758))
* **api:** add cursor pagination for documents list and conversation messages ([1daa0b8](https://github.com/ADI-2707/Chat-With-Your-Document/commit/1daa0b8b77d35030bd10d2c1ce5f4ff83055de19))
* **api:** add cursor-based pagination to GET /conversations ([33caa51](https://github.com/ADI-2707/Chat-With-Your-Document/commit/33caa51ec7184d336e8525bb4aec3206a54c2bf4))
* **api:** add first_name and last_name columns to users schema ([f62d288](https://github.com/ADI-2707/Chat-With-Your-Document/commit/f62d2889d1c4f89d9336ac442bf5d47fbc7cc683))
* **api:** add POST /account/password endpoint with lockout and session rotation ([f75b343](https://github.com/ADI-2707/Chat-With-Your-Document/commit/f75b34366f25008735506045d84988c54bb6e12f))
* **api:** bootstrap express 5 app, config, logging, and security middleware ([01dc4cf](https://github.com/ADI-2707/Chat-With-Your-Document/commit/01dc4cf5ccad70a92554521f56bd32d89b64b0e4))
* **api:** enforce multi-key failed-attempt incremental auth locks ([7f8d5e9](https://github.com/ADI-2707/Chat-With-Your-Document/commit/7f8d5e9ca38cda6b5ac01af3d7e643e55a90d59c))
* **api:** persist and return firstName and lastName across auth endpoints ([10f3de0](https://github.com/ADI-2707/Chat-With-Your-Document/commit/10f3de0dd63715e3354b7282b79894ae70bb4535))
* **api:** support embedded worker, PORT, and /ping for Render free tier ([b5d7ad4](https://github.com/ADI-2707/Chat-With-Your-Document/commit/b5d7ad45760c0edbdf53d3fd764fdd3a3e8d17b8))
* **auth:** add signup, login, logout, me, and account deletion routes ([20cb1b5](https://github.com/ADI-2707/Chat-With-Your-Document/commit/20cb1b51139ed1c85ee459292bf4104b94c609f9))
* **auth:** implement argon2id hashing, opaque sessions, and requireAuth ([e7209f7](https://github.com/ADI-2707/Chat-With-Your-Document/commit/e7209f7c6f64bd639a15d7c691e674e898b7a5ef))
* **chat:** implement sse streaming chat endpoints and persistence ([303d8dd](https://github.com/ADI-2707/Chat-With-Your-Document/commit/303d8ddda102f3181aaf3bb160b90e6d27d5043a))
* **chat:** integrate cached single-call document summary into runChatTurn ([1613613](https://github.com/ADI-2707/Chat-With-Your-Document/commit/1613613fd03d8d46c14ae3db1ab7c500ba71e8ec))
* **chat:** persist and redact message unverifiedSentences and closestPassages ([c9783c0](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c9783c05405279c065bc5863c22d2930d1bed1a7))
* **chat:** support multi-document summary scope within 4K token budget ([217dfef](https://github.com/ADI-2707/Chat-With-Your-Document/commit/217dfefa32b44e8145f2a3c3c61b1b80ea80bb38))
* **db:** add auth_rate_limits table and migration ([5788f4e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/5788f4e47d5dd63eea5b865b225c08fedca0e1a5))
* **db:** add document_summaries migration with forced RLS and grants ([b1e2d2e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/b1e2d2e4cfb3ed1f09206a92e9f6ec757e4cffff))
* **db:** add document_summaries table to Drizzle schema ([34e1f90](https://github.com/ADI-2707/Chat-With-Your-Document/commit/34e1f90c27bb20e6c52f2b22ae85c604608d1120))
* **db:** add rls migrations, generated tsvector, and withUser wrapper ([15d4f72](https://github.com/ADI-2707/Chat-With-Your-Document/commit/15d4f72a9156b55594d734e1cda5907d4269d3f8))
* **db:** add unverified_sentences and closest_passages columns to messages ([4c70399](https://github.com/ADI-2707/Chat-With-Your-Document/commit/4c7039988212c0fa5eaf757521c3da76740aab77))
* **db:** define drizzle schema with composite foreign keys and enums ([c902b1e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c902b1e6dbb7af5c9b115b20a2d98adbe1efe999))
* **documents:** add upload, versioning decision, and sandboxed file endpoints ([339407a](https://github.com/ADI-2707/Chat-With-Your-Document/commit/339407aeba555e645c8013d8585143d8dac0a654))
* **documents:** implement magic-byte detection and title normalization ([cec4496](https://github.com/ADI-2707/Chat-With-Your-Document/commit/cec4496868bdf6b5bcb15defbb87d24e47ca8c9e))
* **embed:** add local bge-small embedder with cls pooling and sanity test ([d8cb669](https://github.com/ADI-2707/Chat-With-Your-Document/commit/d8cb6690f05fdceb0625c810f09f97a5c9b8cefd))
* **eval:** add rag evaluation harness and threshold sweep results ([c89e2bf](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c89e2bfb8e31a81b90129858dd3928afad54abd7))
* **ingest:** add bge-tokenizer chunking with context headers and table splits ([f7b8f69](https://github.com/ADI-2707/Chat-With-Your-Document/commit/f7b8f69a75a28a8fcbe5d8c5526760570f80a9cc))
* **ingest:** add layout-aware pdf, docx, markdown, and text parsers ([067607b](https://github.com/ADI-2707/Chat-With-Your-Document/commit/067607baba65572972203f6106ef3de1a744dd98))
* **ingest:** detect aligned two-column PDF tables ([2e1a646](https://github.com/ADI-2707/Chat-With-Your-Document/commit/2e1a646cb2beb79a7f41d5147fc2abec077d081c))
* **ingest:** implement table anchor clustering and multi-page merging ([32f3f23](https://github.com/ADI-2707/Chat-With-Your-Document/commit/32f3f23377255b53ae671909142b88ea4a92c332))
* **ingest:** persist versioned summaries and purge stale cache on upgrade ([40ef397](https://github.com/ADI-2707/Chat-With-Your-Document/commit/40ef397b709931b091b266c5a0738f946f77e155))
* **ingest:** wire ingestion pipeline with atomic version switch ([bf227a3](https://github.com/ADI-2707/Chat-With-Your-Document/commit/bf227a3fde8579923201e1827096d48c6f237d0f))
* persist answer diagnostics, harden RAG retrieval/gating, add 2-col PDF tables, and polish chat/library UX ([c06d563](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c06d563b6ac3f13ef533559ce88a8159e6f5187d))
* **rag:** add citation-enforced summary prompt builder within 4K budget ([c6aefff](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c6aefffa9720cc955b65f3c90d5ebea70a449364))
* **rag:** add deterministic zero-token summary intent classifier ([d83eb80](https://github.com/ADI-2707/Chat-With-Your-Document/commit/d83eb8016878fc025f7effffdecacb816493b182))
* **rag:** add local cross-encoder reranker and pre-llm evidence gate ([b7dea4f](https://github.com/ADI-2707/Chat-With-Your-Document/commit/b7dea4f90485e00ab7675621eaf083e622a8dbf0))
* **rag:** build delimited prompt assembler and streaming llm client ([4d2e8bc](https://github.com/ADI-2707/Chat-With-Your-Document/commit/4d2e8bc4f0947961d8ce9838ac5137a2996c86cd))
* **rag:** implement hybrid vector and fts retrieval with rrf fusion ([ae8ec0b](https://github.com/ADI-2707/Chat-With-Your-Document/commit/ae8ec0bf5c44782a27e6e95e01fb3ba3ce6b1719))
* **rag:** implement local centroid-MMR chunk selector for summaries ([b3f9e81](https://github.com/ADI-2707/Chat-With-Your-Document/commit/b3f9e818cda503f4b0f7bc21c899f02f5fc20eb7))
* **rag:** refine summary intent words and disclose multi-doc scope cap ([78b383c](https://github.com/ADI-2707/Chat-With-Your-Document/commit/78b383c69927645b2ad31799ea15cd4f284fd93b))
* **rag:** verify citations and cross-check numbers server-side ([5af05c1](https://github.com/ADI-2707/Chat-With-Your-Document/commit/5af05c13bb9c2d153e56771b2679e8390b24ac20))
* **shared,api:** add retryAfterSeconds error contract and auth lock policies ([338dbee](https://github.com/ADI-2707/Chat-With-Your-Document/commit/338dbee19d10df7fb3f0f4b97246f332ea79e04f))
* **shared:** add document summary coverage and citation schemas ([1175987](https://github.com/ADI-2707/Chat-With-Your-Document/commit/117598709e19057c8584eb31184ef9094fb82694))
* **shared:** add optional unverifiedSentences and closestPassages to MessageSchema ([c89da4c](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c89da4c816093b565a2409da9eae381147c4bdd2))
* **shared:** define zod api contracts, limits, errors, and sse schemas ([af8f22b](https://github.com/ADI-2707/Chat-With-Your-Document/commit/af8f22b5c174be0286de987cbf6d383183374652))
* **shared:** require firstName and lastName on signup and expose user names ([7e59506](https://github.com/ADI-2707/Chat-With-Your-Document/commit/7e595065b91959201ebbe49bb6b86d7eedb9ec90))
* UX & responsive shell overhaul, theme switcher, change password, document scoping, and incremental auth locks ([85c8369](https://github.com/ADI-2707/Chat-With-Your-Document/commit/85c8369a3881b81c6108826e6847dcc5166be979))
* **web:** add Ask link to open single-document scoped chat from library ([0ce727e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/0ce727ef56d1996cb947c811c08c12e8efe449e6))
* **web:** add auto-scroll to latest question, UiLock, and responsive professional ChatWorkspace layout ([4f3056a](https://github.com/ADI-2707/Chat-With-Your-Document/commit/4f3056a6cce8ff58b787e6935d704f833a914a4e))
* **web:** add change password form and tests to settings page ([09cbda6](https://github.com/ADI-2707/Chat-With-Your-Document/commit/09cbda672469c9b17a7b0c4ed12c263769d00468))
* **web:** add conversation deletion UI and uncap sidebar history list ([87e5751](https://github.com/ADI-2707/Chat-With-Your-Document/commit/87e575161f525732d02479af2ad52d81cc00ff27))
* **web:** add custom sidebar SVG icons, UserAvatar, and gradient Button variant ([db35c80](https://github.com/ADI-2707/Chat-With-Your-Document/commit/db35c80accf9f522165ae961c3f7d857cd8e6cce))
* **web:** add expandable document outline preview in library rows ([71289aa](https://github.com/ADI-2707/Chat-With-Your-Document/commit/71289aa61eb602d92169b0e5c19b1e1e4384eab5))
* **web:** add light, soft-black dark, and window theme selector in settings ([b32de52](https://github.com/ADI-2707/Chat-With-Your-Document/commit/b32de52048323267b4e4a306dd34c3fe175122f9))
* **web:** add login, signup, settings pages, and authenticated app shell ([9518519](https://github.com/ADI-2707/Chat-With-Your-Document/commit/9518519a7e1659f51be275722e621013dbb33ee1))
* **web:** add quick summarize button on ready document library rows ([c129454](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c129454979c07e37c80e8ad145b1078081f7d282))
* **web:** add responsive AppTopbar with UserAvatar circle and account menu ([eec1680](https://github.com/ADI-2707/Chat-With-Your-Document/commit/eec168039692733f1188771722403d56185233e8))
* **web:** add reusable InfiniteScrollSentinel and paginated documents/messages API clients ([2618b80](https://github.com/ADI-2707/Chat-With-Your-Document/commit/2618b802094a406e9734b4b406f0b32715d8ee39))
* **web:** add reusable Skeleton UI component with shape and multi-line variants ([a5425d1](https://github.com/ADI-2707/Chat-With-Your-Document/commit/a5425d148bb6a152393a28255aee361b3e74e868))
* **web:** add reusable Tooltip and UiLock UI components ([552cbb9](https://github.com/ADI-2707/Chat-With-Your-Document/commit/552cbb94189a5ff5ff37199014240a88fbff25ae))
* **web:** add summarize starter prompt and chat URL query hydration ([cbc06ac](https://github.com/ADI-2707/Chat-With-Your-Document/commit/cbc06ac40b7dec2658ad086acbc2dc3388f02145))
* **web:** animate SourcesPanel slide open and collapse transitions like sidebar ([a411950](https://github.com/ADI-2707/Chat-With-Your-Document/commit/a4119508011f05b0e264e5040a7f6b02c595656a))
* **web:** build semantic ui primitives and typed api client ([ea6720f](https://github.com/ADI-2707/Chat-With-Your-Document/commit/ea6720f2b7e4f6ccd3c7e157316005607fb4a694))
* **web:** build streaming chat ui, citation chips, and sources panel ([0a2e550](https://github.com/ADI-2707/Chat-With-Your-Document/commit/0a2e550a6b03b2d502ffe68b79703f68b713cc49))
* **web:** build virallens landing page and complete accessibility pass ([2a6fa22](https://github.com/ADI-2707/Chat-With-Your-Document/commit/2a6fa220fc43bf205e736d8fa4216775b39b5683))
* **web:** collect first and last name on signup and apply UiLock to auth and settings ([bda4be6](https://github.com/ADI-2707/Chat-With-Your-Document/commit/bda4be68d35b8a0e4bda71ea154450a5daf8d2bb))
* **web:** configure next 16 proxy rewrites, csp, and virallens tokens ([46c88c8](https://github.com/ADI-2707/Chat-With-Your-Document/commit/46c88c8f6325fe10c4fb5ad3e699429e6b24f9e4))
* **web:** display incremental lock countdown and lock forms during cooldown ([7e1314d](https://github.com/ADI-2707/Chat-With-Your-Document/commit/7e1314def2d025789ca54d3730a9306de94e5b90))
* **web:** implement collapsible AppSidebar with custom SVG tooltip, version footer, and infinite-scroll chats ([b2b5b93](https://github.com/ADI-2707/Chat-With-Your-Document/commit/b2b5b93d956f3b257bbbe443e0d32ba735d0f9d8))
* **web:** implement document library dropzone, polling, and version prompt ([154eff8](https://github.com/ADI-2707/Chat-With-Your-Document/commit/154eff896c1e5136d1c73958569b9e40d1e4d571))
* **web:** integrate reusable Skeleton, UiLock, and responsive spacing in Library ([d5b2dc7](https://github.com/ADI-2707/Chat-With-Your-Document/commit/d5b2dc7809fbcab6fb3033910fac5e876efd1bfc))
* **web:** merge chat header into single AppTopbar and fix doc count pluralization ([2fafb25](https://github.com/ADI-2707/Chat-With-Your-Document/commit/2fafb250d676806319bde23495cddc10d4d89bbb))
* **web:** redesign landing hero with ViralLens gradient wave and responsive multi-breakpoint layout ([9e4eccd](https://github.com/ADI-2707/Chat-With-Your-Document/commit/9e4eccde853f082152f7c086f7778335c48ce2d3))
* **web:** refine MessageList and DocScopePicker with professional cards, copy action, and question scroll target ([930e4fd](https://github.com/ADI-2707/Chat-With-Your-Document/commit/930e4fdc9396d2aa99f1ff1431c01596e274e8ce))
* **web:** render persisted unverifiedSentences and closestPassages on reload ([4ee67cd](https://github.com/ADI-2707/Chat-With-Your-Document/commit/4ee67cd7d5788fd3a5663525e2a8c628d32e756f))
* **web:** replace sonner with custom animated Toast UI component ([dd9549a](https://github.com/ADI-2707/Chat-With-Your-Document/commit/dd9549a89a37346791c05765cc4e3884bc276004))
* **web:** smoothly scroll to #how-it-works and use crisp white text on hero secondary CTA ([8dc93dd](https://github.com/ADI-2707/Chat-With-Your-Document/commit/8dc93dd12b4f6fb01608ae1f7896b4b8c0eac408))
* **web:** style Ask button with blue-orange gradient and refine Composer layout ([59b8965](https://github.com/ADI-2707/Chat-With-Your-Document/commit/59b89657a8d2c04f9dc9baf83edabe4daf1d7393))
* **web:** switch DocScopePicker to searchable popover for &gt;5 documents ([e2abfe5](https://github.com/ADI-2707/Chat-With-Your-Document/commit/e2abfe5bbd08a3fe1afab141a4e2caa5e01b370b))
* **web:** update conversationsApi.list to support cursor pagination ([937a844](https://github.com/ADI-2707/Chat-With-Your-Document/commit/937a844e6b596e08c90923a10f91250ac20b4ad5))
* **web:** wire infinite scroll with Skeleton and complete UiLock coverage across Library and Chat ([6a55cc3](https://github.com/ADI-2707/Chat-With-Your-Document/commit/6a55cc3e0074c040771dd74f1d3752f70ee557eb))
* **worker:** implement skip-locked postgres job queue and crash reaper ([a4ebc1b](https://github.com/ADI-2707/Chat-With-Your-Document/commit/a4ebc1b75af8ab7d51bc396004cb11e9b687a668))


### Bug Fixes

* **api:** prevent weak cross-document chunks from backfilling evidence gate ([252e4c4](https://github.com/ADI-2707/Chat-With-Your-Document/commit/252e4c46d01c9dcc403a85bc2f36d2a39e89e9d8))
* **auth:** unwrap drizzle error cause and use ipv6-safe rate limit keys ([e8e995e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/e8e995e7924328712fd47a066a72e9850cea676c))
* **rag:** expand only follow-up or anaphoric queries in buildRetrievalQuery ([2220619](https://github.com/ADI-2707/Chat-With-Your-Document/commit/222061989a5612e6affb4dc50792fe80b40c160c))
* **rag:** lower gpt-oss reasoning effort and raise output token limit ([32c2fbb](https://github.com/ADI-2707/Chat-With-Your-Document/commit/32c2fbb7d12076e5ef597d9eb60e4513a14859e6))
* **rag:** normalize fullwidth citation brackets and preserve closest passages ([2e2ac51](https://github.com/ADI-2707/Chat-With-Your-Document/commit/2e2ac51502668630cf8c22fa13d64fb63ee9d1d3))
* **rag:** retain secondary above-floor passages in evidence gate ([e2fc02e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/e2fc02e33b2af54fb11bb8694e4cbfe835765e6a))
* **rag:** suppress NOT_FOUND prefix flash during answer streaming ([db10b91](https://github.com/ADI-2707/Chat-With-Your-Document/commit/db10b9162eb2215edd88ac2365d04d996b814d49))
* **rag:** use sql.join IN clause for scoped documentIds filtering ([f74e43a](https://github.com/ADI-2707/Chat-With-Your-Document/commit/f74e43ac13689a1fd35455486cd5277c3c907894))
* **web:** align collapsed and expanded sidebar spacing, remove expand tooltip, and center version ([c02d258](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c02d258c8eebf2aa63f401d99d70a97e5a4951c3))
* **web:** default theme to light while persisting user preference ([1eb7dd1](https://github.com/ADI-2707/Chat-With-Your-Document/commit/1eb7dd16fd123bd2c26b325084abb8d8784d1d86))
* **web:** expand sidebar from collapsed icon with tooltip and omit tooltip on collapse button ([66dca7e](https://github.com/ADI-2707/Chat-With-Your-Document/commit/66dca7ebd0a3d711d0db9b97b8f47c2b265c4c9d))
* **web:** keep document type chip and version indicator inline with title ([3159ecd](https://github.com/ADI-2707/Chat-With-Your-Document/commit/3159ecdcf7d70c050354efab948e2e30e095602b))
* **web:** keep SourcesPanel closed by default on all screen sizes ([1e15516](https://github.com/ADI-2707/Chat-With-Your-Document/commit/1e155168c55c7ecdd2ed1ee72ce6f974ff71a75a))
* **web:** portal Tooltip to body to prevent clipping and add Upload doc link in chat ([63cd663](https://github.com/ADI-2707/Chat-With-Your-Document/commit/63cd663f009820e750abde13fefcc9770654a56e))
* **web:** preserve existing chat messages when zero ready documents exist ([3c075a0](https://github.com/ADI-2707/Chat-With-Your-Document/commit/3c075a09f771145edaad215317bbe81fd08e1880))
* **web:** remove outline button and panel from document library rows ([fb46d6c](https://github.com/ADI-2707/Chat-With-Your-Document/commit/fb46d6c6f0842c46f1f42ce438dbbcb4dff1a51d))
* **web:** replace outline starter prompts with universal document questions ([ca6670b](https://github.com/ADI-2707/Chat-With-Your-Document/commit/ca6670b17999f1f9fcccf9b2ab7fee0cad96ec57))
* **web:** restore document scope from conversation history on reload ([26c1b01](https://github.com/ADI-2707/Chat-With-Your-Document/commit/26c1b013bd9f1a4fa3b9e433b303c9732ee28569))
* **web:** stack document cards on mobile to remove whitespace and blur SourcesPanel focus on close ([56a3a89](https://github.com/ADI-2707/Chat-With-Your-Document/commit/56a3a8972c15a07cdf19d340a9dccbaa2498ba57))
* **web:** use tailwind v4 variable syntax, dev csp unsafe-eval, and icon ([e99bef4](https://github.com/ADI-2707/Chat-With-Your-Document/commit/e99bef4928700d63057800d804b3a4548fa36e5c))


### Performance Improvements

* **db:** add pgvector HNSW cosine index on chunks.embedding ([c975c1d](https://github.com/ADI-2707/Chat-With-Your-Document/commit/c975c1d5bad6970d8f20440ce5631495dfb6cc1f))


### Refactoring

* **web:** add reusable IconButton for shell and panel controls ([8e86c84](https://github.com/ADI-2707/Chat-With-Your-Document/commit/8e86c84f3484df3b63cf9458ad75378f99b64e81))
* **web:** extract reusable Alert component ([f9ea815](https://github.com/ADI-2707/Chat-With-Your-Document/commit/f9ea815b578a5225bdd7c53718558220a73bc862))
* **web:** move duplicated document icon into shared icons module ([70a066d](https://github.com/ADI-2707/Chat-With-Your-Document/commit/70a066df242050d40a8343809a014d7239f2c295))

## [1.0.0] - 2026-12-12

### Features

- Multi-tenant authentication with Argon2id password hashing, `httpOnly` session cookies, and Postgres Row-Level Security (`lens_app`).
- Asynchronous ingestion pipeline for PDF, DOCX, TXT, and CSV documents with local ONNX embeddings (`Xenova/bge-small-en-v1.5`).
- Hybrid retrieval combining `pgvector` HNSW vector search and Postgres full-text search with local cross-encoder reranking (`Xenova/ms-marco-MiniLM-L-6-v2`).
- Citation-verified RAG answers via Groq with automatic refusal on weak evidence.
- Embedded ingestion worker mode (`RUN_EMBEDDED_WORKER=true`), `PORT` support, and lightweight `GET /ping` endpoint for free-tier cloud hosting.
- Production deployment across Vercel (Next.js 16), Render (Express 5 + Docker), and Neon (PostgreSQL 17 + `pgvector`).
