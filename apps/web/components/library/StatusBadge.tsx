import type { VersionStatus } from '@lens/shared';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';

const LABELS: Record<VersionStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  ready: 'Ready',
  failed: 'Failed',
  superseded: 'Replaced',
};

export function StatusBadge({ status }: { status: VersionStatus }) {
  if (status === 'processing') {
    return (
      <Badge variant="processing">
        <Spinner className="h-3 w-3" />
        <span>{LABELS[status]}</span>
      </Badge>
    );
  }
  if (status === 'ready') {
    return <Badge variant="ready">{LABELS[status]}</Badge>;
  }
  if (status === 'failed') {
    return <Badge variant="failed">{LABELS[status]}</Badge>;
  }
  if (status === 'superseded') {
    return <Badge variant="warning">{LABELS[status]}</Badge>;
  }
  return <Badge variant="neutral">{LABELS[status]}</Badge>;
}
