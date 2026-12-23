import { Badge } from '@/components/ui/badge';
import { statusLabels, type ApplicationStatus } from './applicationStatus';

// Written out in full: Tailwind only generates classes it finds in the source,
// so `bg-status-${status}` would have no styles.
const statusClasses: Record<ApplicationStatus, string> = {
  WISHLIST: 'bg-status-wishlist text-status-wishlist-foreground',
  APPLIED: 'bg-status-applied text-status-applied-foreground',
  OA: 'bg-status-oa text-status-oa-foreground',
  INTERVIEW: 'bg-status-interview text-status-interview-foreground',
  OFFER: 'bg-status-offer text-status-offer-foreground',
  REJECTED: 'bg-status-rejected text-status-rejected-foreground',
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <Badge className={statusClasses[status]}>{statusLabels[status]}</Badge>;
}
