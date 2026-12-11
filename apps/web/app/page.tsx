import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[--color-hero] px-6 text-white">
      <h1 className="font-[family-name:var(--font-display)] text-[length:var(--text-display)] font-semibold">
        Answers you can trace.
      </h1>
      <div className="mt-6 flex gap-4">
        <Link
          href="/signup"
          className="rounded-[--radius-md] bg-[--color-brand] px-5 py-2.5 font-medium text-[--color-on-brand]"
        >
          Get started
        </Link>
        <Link href="/login" className="rounded-[--radius-md] border border-white/25 px-5 py-2.5">
          Sign in
        </Link>
      </div>
    </main>
  );
}
