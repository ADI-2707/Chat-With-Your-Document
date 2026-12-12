'use client';

import type { UploadMode } from '@lens/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DocumentRow } from '@/components/library/DocumentRow';
import { UploadDropzone } from '@/components/library/UploadDropzone';
import { VersionPrompt, type VersionCandidate } from '@/components/library/VersionPrompt';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfiniteScrollSentinel } from '@/components/ui/InfiniteScrollSentinel';
import { Skeleton } from '@/components/ui/Skeleton';
import { ApiError, documentsApi } from '@/lib/api';

const DOCUMENTS_PAGE_SIZE = 15;

export default function LibraryPage() {
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [candidate, setCandidate] = useState<VersionCandidate | null>(null);

  const docsQuery = useInfiniteQuery({
    queryKey: ['documents-page'],
    queryFn: ({ pageParam }) =>
      documentsApi.listPage({ limit: DOCUMENTS_PAGE_SIZE, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchInterval: (query) => {
      const items = (query.state.data?.pages ?? []).flatMap((page) => page.items);
      const hasActiveJob = items.some(
        (d) =>
          d.currentVersion?.status === 'queued' ||
          d.currentVersion?.status === 'processing' ||
          d.processingVersion?.status === 'queued' ||
          d.processingVersion?.status === 'processing',
      );
      return hasActiveJob ? 2000 : false;
    },
  });

  async function invalidateDocumentQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['documents-page'] }),
      queryClient.invalidateQueries({ queryKey: ['documents'] }),
    ]);
  }

  async function executeUpload(file: File, mode: UploadMode, documentId?: string) {
    setUploading(true);
    setProgress(0);
    try {
      const response = await documentsApi.upload(file, mode, documentId, setProgress);
      if (response.needsDecision) {
        setPendingFile(file);
        setCandidate(response.candidate);
        return;
      }
      setPendingFile(null);
      setCandidate(null);
      toast.success('Document queued for indexing.');
      await invalidateDocumentQueries();
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.message);
      } else {
        toast.error('Upload failed.');
      }
    } finally {
      setUploading(false);
    }
  }

  const renameMutation = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => documentsApi.rename(id, title),
    onSuccess: async () => {
      toast.success('Document renamed.');
      await invalidateDocumentQueries();
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Rename failed.');
    },
  });

  const retryMutation = useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      documentsApi.retry(id, versionId),
    onSuccess: async () => {
      toast.success('Re-queued document version.');
      await invalidateDocumentQueries();
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Retry failed.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: async () => {
      toast.success('Document and derived answers permanently deleted.');
      await Promise.all([
        invalidateDocumentQueries(),
        queryClient.invalidateQueries({ queryKey: ['conversations'] }),
      ]);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Delete failed.');
    },
  });

  const docs = useMemo(
    () => (docsQuery.data?.pages ?? []).flatMap((page) => page.items),
    [docsQuery.data],
  );

  const handleLoadMore = useCallback(() => {
    if (docsQuery.hasNextPage && !docsQuery.isFetchingNextPage) {
      void docsQuery.fetchNextPage();
    }
  }, [docsQuery]);

  return (
    <div className="mx-auto max-w-(--container-max-library) space-y-6 px-(--gutter-mobile) py-6 sm:px-(--gutter-tablet) sm:py-8 lg:px-(--gutter-desktop)">
      <div>
        <h1 className="text-[length:var(--text-h1)] font-semibold text-(--color-text)">
          Your documents
        </h1>
        <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
          Files are parsed and embedded privately. Only the latest version answers questions.
        </p>
      </div>

      <UploadDropzone
        uploading={uploading}
        progress={progress}
        onSelectFile={(file) => void executeUpload(file, 'auto')}
      />

      <div aria-live="polite" className="space-y-3">
        {docsQuery.isLoading ? (
          <div className="space-y-3" data-testid="library-docs-skeleton">
            <Skeleton variant="card" className="h-24 w-full" />
            <Skeleton variant="card" className="h-24 w-full" />
          </div>
        ) : docs.length === 0 ? (
          <EmptyState
            icon={
              <svg
                className="h-10 w-10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <path d="M14 2v6h6" />
              </svg>
            }
            title="No documents uploaded yet"
            description="Upload a PDF, Word document, or Markdown file above to start asking grounded questions."
          />
        ) : (
          <>
            {docs.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                onRename={(id, title) => renameMutation.mutate({ id, title })}
                onRetry={(id, versionId) => retryMutation.mutate({ id, versionId })}
                onDelete={(id) => deleteMutation.mutate(id)}
                busyDelete={deleteMutation.isPending}
                busyRetry={retryMutation.isPending}
                busyRename={renameMutation.isPending}
              />
            ))}
            <InfiniteScrollSentinel
              hasMore={Boolean(docsQuery.hasNextPage)}
              loading={docsQuery.isFetchingNextPage}
              onLoadMore={handleLoadMore}
              testId="library-docs-sentinel"
              loadingTestId="library-docs-loading-more"
              skeleton={
                <div className="space-y-3">
                  <Skeleton variant="card" className="h-24 w-full" />
                  <Skeleton variant="card" className="h-24 w-full" />
                </div>
              }
            />
          </>
        )}
      </div>

      <VersionPrompt
        open={Boolean(candidate)}
        candidate={candidate}
        busy={uploading}
        onClose={() => {
          setCandidate(null);
          setPendingFile(null);
        }}
        onReplace={() => {
          if (pendingFile && candidate) {
            void executeUpload(pendingFile, 'new_version', candidate.documentId);
          }
        }}
        onKeepBoth={() => {
          if (pendingFile) {
            void executeUpload(pendingFile, 'new_document');
          }
        }}
      />
    </div>
  );
}
