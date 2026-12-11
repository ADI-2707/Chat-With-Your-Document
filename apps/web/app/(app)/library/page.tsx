import { SectionLabel } from '@/components/ui/SectionLabel';

export default function LibraryPlaceholderPage() {
  return (
    <div className="mx-auto max-w-4xl p-8">
      <SectionLabel number="01" label="Library" />
      <h1 className="mt-1 text-[length:var(--text-h1)] font-semibold">Documents</h1>
    </div>
  );
}
