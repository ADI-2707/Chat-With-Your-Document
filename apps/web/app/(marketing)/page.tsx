import { cookies } from 'next/headers';
import Link from 'next/link';
import { ArrowLink } from '@/components/ui/ArrowLink';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';

export default async function LandingPage() {
  const cookieStore = await cookies();
  const isSignedIn = Boolean(cookieStore.get('lens_session')?.value);

  return (
    <div className="min-h-screen bg-(--color-bg) text-(--color-text)">
      <header className="border-b border-white/10 bg-(--color-hero) text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-[length:var(--text-h3)] font-semibold tracking-tight">
              Lens Docs
            </span>
            <span className="text-[length:var(--text-micro)] text-white/65">by ViralLens</span>
          </Link>

          <nav aria-label="Landing navigation" className="flex items-center gap-6">
            <a
              href="#how-it-works"
              className="hidden text-[length:var(--text-small)] text-white/80 hover:text-white sm:inline"
            >
              How it works
            </a>
            <a
              href="#security"
              className="hidden text-[length:var(--text-small)] text-white/80 hover:text-white sm:inline"
            >
              Security
            </a>
            {isSignedIn ? (
              <Link
                href="/library"
                className="rounded-(--radius-md) bg-(--color-brand) px-4 py-2 text-[length:var(--text-small)] font-medium text-(--color-on-brand) transition-colors hover:bg-(--color-brand-hover)"
              >
                Open library
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-[length:var(--text-small)] text-white/85 hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-(--radius-md) bg-(--color-brand) px-4 py-2 text-[length:var(--text-small)] font-medium text-(--color-on-brand) transition-colors hover:bg-(--color-brand-hover)"
                >
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section
          className="relative overflow-hidden bg-(--color-hero) px-6 py-24 text-white"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(0, 0, 255, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(0, 0, 255, 0.14) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        >
          <div className="mx-auto max-w-6xl">
            <p className="font-mono text-[length:var(--text-micro)] uppercase tracking-[0.1em] text-(--color-vl-blue-200)">
              Grounded Document Intelligence
            </p>
            <h1 className="mt-4 max-w-3xl font-[family-name:var(--font-display)] text-[length:var(--text-display)] font-semibold leading-[1.05] tracking-[-0.03em]">
              Answers you can trace.
            </h1>
            <p className="mt-6 max-w-2xl text-[length:var(--text-h3)] leading-[1.55] text-white/80">
              Upload contracts, policies and reports. Ask in plain language. Every answer shows the
              page it came from, and if it isn&apos;t in your documents, we&apos;ll say so.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <Link
                href={isSignedIn ? '/library' : '/signup'}
                className="rounded-(--radius-md) bg-(--color-brand) px-5 py-3 text-[length:var(--text-body)] font-medium text-(--color-on-brand) transition-colors hover:bg-(--color-brand-hover) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
              >
                {isSignedIn ? 'Open library' : 'Create free account'}
              </Link>
              <ArrowLink
                href="#how-it-works"
                className="text-white hover:text-(--color-vl-blue-200)"
              >
                See how it works
              </ArrowLink>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="font-[family-name:var(--font-display)] text-[length:var(--text-h1)] font-semibold text-(--color-text)">
            How it works
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <Card className="space-y-3">
              <SectionLabel number="01" label="Upload" />
              <h3 className="text-[length:var(--text-h3)] font-semibold text-(--color-text)">
                PDF, Word, text &amp; tables
              </h3>
              <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                Layout-aware parsing reconstructs multi-page tables, preserves page numbers, and
                computes embeddings locally in a background worker.
              </p>
            </Card>
            <Card className="space-y-3">
              <SectionLabel number="02" label="Ask" />
              <h3 className="text-[length:var(--text-h3)] font-semibold text-(--color-text)">
                Plain-language questions
              </h3>
              <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                Hybrid vector and keyword search with cross-encoder reranking finds exact clauses,
                numbers, and table rows across your selected documents.
              </p>
            </Card>
            <Card className="space-y-3">
              <SectionLabel number="03" label="Verify" />
              <h3 className="text-[length:var(--text-h3)] font-semibold text-(--color-text)">
                Click any citation
              </h3>
              <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                Inspect the exact snippet in the sources panel and open the original PDF directly to
                the cited page.
              </p>
            </Card>
          </div>
        </section>

        <section
          id="security"
          className="border-t border-(--color-border) bg-(--color-surface) px-6 py-20"
        >
          <div className="mx-auto max-w-6xl">
            <SectionLabel number="04" label="Security & Privacy" />
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-[length:var(--text-h1)] font-semibold text-(--color-text)">
              Why teams trust it
            </h2>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <Card className="space-y-2">
                <h3 className="text-[length:var(--text-h3)] font-semibold">Private by design</h3>
                <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                  Forced PostgreSQL Row-Level Security and composite foreign keys isolate every
                  tenant at the database layer. Foreign or missing IDs always return 404.
                </p>
              </Card>
              <Card className="space-y-2">
                <h3 className="text-[length:var(--text-h3)] font-semibold">
                  Atomic version replacement
                </h3>
                <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                  Uploading a newer version keeps v1 active during indexing, then atomically swaps
                  to v2 and purges old chunks and file bytes in one transaction.
                </p>
              </Card>
              <Card className="space-y-2">
                <h3 className="text-[length:var(--text-h3)] font-semibold">Delete means deleted</h3>
                <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                  Deleting a document removes its binary file, versions, and vectors while redacting
                  earlier chat answers and citation snippets in the same transaction.
                </p>
              </Card>
              <Card className="space-y-2">
                <h3 className="text-[length:var(--text-h3)] font-semibold">
                  Refuses rather than guesses
                </h3>
                <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                  A pre-LLM evidence gate blocks weak matches before generation, and server-side
                  citation checks reject uncited answers and flag mismatched numbers.
                </p>
              </Card>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-(--color-border) bg-(--color-bg) px-6 py-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between text-[length:var(--text-small)] text-(--color-text-secondary)">
          <span>Lens Docs · a ViralLens product</span>
          <span>© 2026</span>
        </div>
      </footer>
    </div>
  );
}
