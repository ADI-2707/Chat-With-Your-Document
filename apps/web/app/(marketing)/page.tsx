import { cookies } from 'next/headers';
import Link from 'next/link';
import { ArrowLink } from '@/components/ui/ArrowLink';
import { Card } from '@/components/ui/Card';
import { ChatBubbleIcon, SourcesIcon, UploadIcon } from '@/components/ui/icons';

export default async function LandingPage() {
  const cookieStore = await cookies();
  const isSignedIn = Boolean(cookieStore.get('lens_session')?.value);

  return (
    <div className="min-h-dvh bg-(--color-bg) text-(--color-text)">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#05050a]/90 text-white backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-(--container-max-marketing) items-center justify-between gap-4 px-(--gutter-mobile) sm:px-(--gutter-tablet) lg:px-(--gutter-desktop)">
          <Link href="/" className="flex min-w-0 items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-[length:var(--text-h3)] font-semibold tracking-tight">
              Lens Docs
            </span>
            <span className="hidden text-[length:var(--text-micro)] text-white/65 xs:inline">
              by ViralLens
            </span>
          </Link>

          <nav aria-label="Landing navigation" className="flex items-center gap-3 sm:gap-6">
            <a
              href="#how-it-works"
              className="hidden text-[length:var(--text-small)] text-white/80 transition-colors hover:text-white md:inline"
            >
              How it works
            </a>
            <a
              href="#security"
              className="hidden text-[length:var(--text-small)] text-white/80 transition-colors hover:text-white md:inline"
            >
              Security
            </a>
            {isSignedIn ? (
              <Link
                href="/library"
                className="rounded-(--radius-pill) bg-(--color-vl-cream) px-4 py-2 text-[length:var(--text-small)] font-semibold text-(--color-vl-ink-950) transition-colors hover:bg-white"
              >
                Open library
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-[length:var(--text-small)] font-medium text-white/85 transition-colors hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-(--radius-pill) bg-(--color-vl-cream) px-4 py-2 text-[length:var(--text-small)] font-semibold text-(--color-vl-ink-950) transition-colors hover:bg-white"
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
          className="relative overflow-hidden bg-(--color-hero) px-(--gutter-mobile) py-16 text-white sm:px-(--gutter-tablet) sm:py-24 lg:px-(--gutter-desktop) lg:py-32"
          style={{ backgroundImage: 'var(--gradient-vl-hero-mesh)' }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 760"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
          >
            <defs>
              <linearGradient id="vl-wave-primary" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ff6b35" stopOpacity="0.95" />
                <stop offset="22%" stopColor="#4f1dff" stopOpacity="0.88" />
                <stop offset="52%" stopColor="#7c2ae8" stopOpacity="0.92" />
                <stop offset="76%" stopColor="#ff7a45" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#3b28ff" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="vl-wave-glow" x1="15%" y1="90%" x2="90%" y2="10%">
                <stop offset="0%" stopColor="#0026ff" stopOpacity="0.7" />
                <stop offset="45%" stopColor="#9333ea" stopOpacity="0.85" />
                <stop offset="75%" stopColor="#ff8552" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.75" />
              </linearGradient>
              <filter id="vl-blur-heavy" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="44" />
              </filter>
              <filter id="vl-blur-soft" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="24" />
              </filter>
            </defs>
            <path
              d="M -120 760 C 160 520, 420 120, 740 310 C 980 450, 1140 160, 1480 -60 L 1540 380 C 1220 520, 960 720, 560 590 C 310 510, 160 740, -60 820 Z"
              fill="url(#vl-wave-primary)"
              filter="url(#vl-blur-heavy)"
            />
            <path
              d="M 80 790 C 340 520, 540 240, 820 380 C 1030 485, 1210 210, 1480 40 L 1480 260 C 1240 430, 1020 580, 760 490 C 500 400, 320 660, 160 810 Z"
              fill="url(#vl-wave-glow)"
              filter="url(#vl-blur-soft)"
              opacity="0.85"
            />
          </svg>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#05050a]/30 via-transparent to-[#05050a]/45"
          />

          <div className="relative z-10 mx-auto max-w-(--container-max-marketing)">
            <p className="font-mono text-[length:var(--text-micro)] uppercase tracking-[0.14em] text-white/75">
              Grounded Document Intelligence
            </p>

            <div className="mt-5 grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.15fr_auto_1fr] lg:gap-12">
              <h1 className="font-[family-name:var(--font-display)] text-[length:var(--text-display)] font-bold uppercase leading-[1.02] tracking-[-0.03em] text-white">
                Answers you can trace.
              </h1>

              <div className="h-[2px] w-16 bg-white/85 lg:hidden" aria-hidden="true" />
              <div
                className="hidden w-[3px] self-stretch bg-white/90 lg:block"
                aria-hidden="true"
              />

              <div className="space-y-7">
                <p className="max-w-xl text-[length:var(--text-h3)] leading-[1.6] text-white/90">
                  Upload contracts, policies and reports. Ask in plain language. Every answer shows
                  the exact page it came from, and if it isn&apos;t in your documents, we&apos;ll
                  say so.
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    href={isSignedIn ? '/library' : '/signup'}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-(--radius-pill) bg-(--color-vl-cream) px-6 py-2.5 text-[length:var(--text-micro)] font-semibold uppercase tracking-[0.08em] text-(--color-vl-ink-950) shadow-(--shadow-float) transition-all hover:-translate-y-0.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {isSignedIn ? 'Open library' : 'Create free account'}
                  </Link>
                  <ArrowLink
                    href="#how-it-works"
                    tone="light"
                    className="inline-flex min-h-[44px] items-center rounded-(--radius-pill) border border-white/25 bg-white/10 px-5 py-2.5 text-[length:var(--text-micro)] font-semibold uppercase tracking-[0.08em] backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    See how it works
                  </ArrowLink>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-16 mx-auto max-w-(--container-max-marketing) px-(--gutter-mobile) py-14 sm:px-(--gutter-tablet) sm:py-20 lg:px-(--gutter-desktop)"
        >
          <div className="h-1 w-14 rounded-full bg-[image:var(--gradient-vl-blue-orange)]" />
          <h2 className="mt-4 font-[family-name:var(--font-display)] text-[length:var(--text-h1)] font-semibold text-(--color-text)">
            How it works
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card className="space-y-3">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-(--radius-md) bg-(--color-surface-muted) text-(--color-brand-text)">
                <UploadIcon />
              </div>
              <h3 className="text-[length:var(--text-h3)] font-semibold text-(--color-text)">
                PDF, Word, text &amp; tables
              </h3>
              <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                Layout-aware parsing reconstructs multi-page tables, preserves page numbers, and
                computes embeddings locally in a background worker.
              </p>
            </Card>
            <Card className="space-y-3">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-(--radius-md) bg-(--color-surface-muted) text-(--color-brand-text)">
                <ChatBubbleIcon />
              </div>
              <h3 className="text-[length:var(--text-h3)] font-semibold text-(--color-text)">
                Plain-language questions
              </h3>
              <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                Hybrid vector and keyword search with cross-encoder reranking finds exact clauses,
                numbers, and table rows across your selected documents.
              </p>
            </Card>
            <Card className="space-y-3 md:col-span-2 lg:col-span-1">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-(--radius-md) bg-(--color-surface-muted) text-(--color-brand-text)">
                <SourcesIcon />
              </div>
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
          className="scroll-mt-16 border-t border-(--color-border) bg-(--color-surface) px-(--gutter-mobile) py-14 sm:px-(--gutter-tablet) sm:py-20 lg:px-(--gutter-desktop)"
        >
          <div className="mx-auto max-w-(--container-max-marketing)">
            <p className="text-[length:var(--text-small)] font-medium text-(--color-text-secondary)">
              Security &amp; Privacy
            </p>
            <h2 className="mt-1 font-[family-name:var(--font-display)] text-[length:var(--text-h1)] font-semibold text-(--color-text)">
              Why teams trust it
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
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

      <footer className="border-t border-white/15 bg-[image:var(--gradient-vl-blue-orange)] px-(--gutter-mobile) py-8 text-white sm:px-(--gutter-tablet) lg:px-(--gutter-desktop)">
        <div className="mx-auto flex max-w-(--container-max-marketing) flex-col gap-2 text-[length:var(--text-small)] font-medium text-white/95 sm:flex-row sm:items-center sm:justify-between">
          <span>Lens Docs · a ViralLens product</span>
          <span>© 2026</span>
        </div>
      </footer>
    </div>
  );
}
