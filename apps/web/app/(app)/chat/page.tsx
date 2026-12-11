import { SectionLabel } from '@/components/ui/SectionLabel';

export default function ChatPlaceholderPage() {
  return (
    <div className="mx-auto max-w-4xl p-8">
      <SectionLabel number="02" label="Ask" />
      <h1 className="mt-1 text-[length:var(--text-h1)] font-semibold">Chat</h1>
    </div>
  );
}
