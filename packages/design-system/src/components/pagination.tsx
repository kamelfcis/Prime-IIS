import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useUiLabels } from '../lib/ui';
import { Button } from './button';

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const labels = useUiLabels();
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={labels.pages} className="flex items-center justify-between gap-3 p-4">
      <Button disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft aria-hidden className="rtl:-scale-x-100" />
        {labels.previous}
      </Button>
      <p aria-live="polite" className="text-small text-muted-foreground tabular-nums">
        {labels.pageOf(page, totalPages)}
      </p>
      <Button disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        {labels.next}
        <ChevronRight aria-hidden className="rtl:-scale-x-100" />
      </Button>
    </nav>
  );
}
