import { ChatWorkspace } from '@/components/chat/ChatWorkspace';

export default async function NewChatPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string; prompt?: string }>;
}) {
  const resolved = await searchParams;
  return (
    <ChatWorkspace
      initialDocId={typeof resolved.docId === 'string' ? resolved.docId : undefined}
      initialPrompt={typeof resolved.prompt === 'string' ? resolved.prompt : undefined}
    />
  );
}
