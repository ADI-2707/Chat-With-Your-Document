# Release Process

**Lens Docs** uses an automated, [Semantic Versioning](https://semver.org/spec/v2.0.0.html) release pipeline powered by **Release Please** and **Conventional Commits**.

Versions start at **`1.0.0`** and are kept in sync across the entire monorepo automatically.

---

## Architecture

| File                                   | Purpose                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `release-please-config.json`           | Defines release strategy, `CHANGELOG.md` sections, and linked workspace `package.json` files.                |
| `.release-please-manifest.json`        | Tracks the current released version (`1.0.0` baseline).                                                      |
| `.github/workflows/release-please.yml` | Runs on every push to `main`; opens/updates the Release PR and tags + publishes GitHub Releases when merged. |
| `.github/workflows/pr-title.yml`       | Validates that every Pull Request title follows Conventional Commits.                                        |
| `CHANGELOG.md`                         | Auto-generated release history grouped by change type.                                                       |

### Files Bumped Automatically

On every release, Release Please updates `"version"` in lockstep across:

- `package.json`
- `apps/api/package.json`
- `apps/web/package.json`
- `packages/shared/package.json`
- `eval/package.json`
- `.release-please-manifest.json`

---

## Conventional Commits → Version Bumps

| Commit / PR Title Pattern                             | SemVer Bump                   | Example                                          |
| ----------------------------------------------------- | ----------------------------- | ------------------------------------------------ |
| `fix: ...`                                            | **Patch** (`1.0.0` → `1.0.1`) | `fix(api): handle expired session redirect`      |
| `perf: ...`                                           | **Patch** (`1.0.0` → `1.0.1`) | `perf(rag): reuse cached reranker logits`        |
| `security: ...`                                       | **Patch** (`1.0.0` → `1.0.1`) | `security(auth): tighten cookie SameSite policy` |
| `feat: ...`                                           | **Minor** (`1.0.0` → `1.1.0`) | `feat(web): add document filter search bar`      |
| `feat!: ...` or `BREAKING CHANGE:` footer             | **Major** (`1.0.0` → `2.0.0`) | `feat(api)!: change citation response schema`    |
| `docs:`, `chore:`, `test:`, `ci:`, `build:`, `style:` | No bump (hidden in changelog) | `chore(deps): bump drizzle-orm`                  |

> **Tip:** PR titles must start with a lowercase letter after the colon (enforced by `.github/workflows/pr-title.yml`).

---

## Day-to-Day Release Workflow

1. **Create a branch** from `main`:
   ```bash
   git checkout -b feat/my-change
   ```
2. **Open a Pull Request** targeting `main` with a Conventional Commit title (for example, `feat(web): add export conversation button`).
3. **Wait for checks to pass:**
   - `CI / verify` (lint, format, typecheck, tests, build, gitleaks)
   - `PR Title Check / validate-title`
4. **Squash and merge** into `main`.
   - Prefer **Squash and merge** so the validated PR title becomes the commit message on `main`.
5. **Release Please runs automatically:**
   - It creates or updates a single **Release PR** (`chore(main): release x.y.z`) with updated versions and `CHANGELOG.md` notes.
6. **Publish the release:**
   - When you are ready to ship, merge the Release PR.
   - Release Please automatically creates the Git tag (`vx.y.z`) and publishes the **GitHub Release** with formatted notes.

---

## One-Time GitHub Repository Setup

Before merging the first PR with this system, enable PR creation for GitHub Actions:

1. Go to **GitHub → Repository → Settings → Actions → General**.
2. Under **Workflow permissions**, select **Read and write permissions**.
3. Check **Allow GitHub Actions to create and approve pull requests**.
4. Click **Save**.

### Recommended Branch Protection (`main`)

Under **Settings → Branches → Branch protection rules** for `main`:

- Require a pull request before merging.
- Require status checks to pass: `verify` and `validate-title`.
- Restrict direct pushes to `main` (except Release Please / admins if needed).

---

## Tagging the Initial `v1.0.0` Release

Because `.release-please-manifest.json` starts at `1.0.0`, tag the baseline release once this branch is merged into `main`:

```bash
git checkout main
git pull
git tag -a v1.0.0 -m "chore(release): 1.0.0"
git push origin v1.0.0
```

Then publish the matching GitHub Release from **Releases → Draft a new release**, pick tag `v1.0.0`, title it `v1.0.0 — Initial Production Release`, and copy the `1.0.0` notes from `CHANGELOG.md`.

Every subsequent `fix:`, `feat:`, or `BREAKING CHANGE:` merged into `main` will automatically open the next Release PR (`1.0.1`, `1.1.0`, or `2.0.0`).

---

## Manual Version Override

To force a specific next version (for example, jumping to `2.0.0`), push a commit to `main` with a `Release-As` footer:

```text
chore: prepare next major release

Release-As: 2.0.0
```

---

## Post-Release Verification

After deploying a new release:

1. Confirm the **Render** API health endpoint returns `{"ok":true,"db":true,...}` at `/health`.
2. Confirm the **Render** keep-alive endpoint returns `{"ok":true}` at `/ping`.
3. Confirm the **Vercel** production deployment matches the latest commit on `main`.
4. Smoke-test signup/login, uploading a small document until status reaches `ready`, and asking a cited question.
