'use client';

import {
  ACCEPTED_EXTENSIONS,
  MAX_DOCUMENTS_PER_USER,
  MAX_FILE_BYTES,
  MAX_PDF_PAGES,
} from '@lens/shared';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { UiLock } from '@/components/ui/UiLock';
import { cn } from '@/lib/cn';

export function UploadDropzone({
  onSelectFile,
  uploading,
  progress,
}: {
  onSelectFile: (file: File) => void;
  uploading: boolean;
  progress: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (uploading) {
      return;
    }
    const file = event.dataTransfer.files[0];
    if (file) {
      onSelectFile(file);
    }
  }

  return (
    <Card
      onDragOver={(e) => {
        e.preventDefault();
        if (!uploading) {
          setDragging(true);
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={cn(
        'border-dashed transition-colors',
        dragging && !uploading ? 'border-(--color-brand) bg-(--color-brand-soft)' : '',
      )}
    >
      <div className="flex flex-col items-center justify-center gap-3 py-4 text-center">
        <UiLock locked={uploading} className="w-full">
          <div className="flex flex-col items-center justify-center gap-3">
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS.join(',')}
              disabled={uploading}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onSelectFile(file);
                  e.target.value = '';
                }
              }}
            />
            <p className="text-[length:var(--text-body)] font-medium text-(--color-text)">
              Drop a PDF, DOCX, TXT, or Markdown file here
            </p>
            <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
              Up to {Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB per file, {MAX_PDF_PAGES} PDF
              pages, {MAX_DOCUMENTS_PER_USER} documents per account.
            </p>
            {!uploading ? (
              <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
                Choose file
              </Button>
            ) : null}
          </div>
        </UiLock>

        {uploading ? (
          <div className="w-full max-w-xs space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-(--color-surface-muted)">
              <div
                className="h-full bg-[image:var(--gradient-vl-blue-orange)] transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="font-mono text-[length:var(--text-micro)] text-(--color-text-secondary)">
              Uploading {progress}%
            </p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
