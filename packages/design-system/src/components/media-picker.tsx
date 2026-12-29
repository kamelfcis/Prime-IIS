import { Check, Image as ImageIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useUiLabels } from '../lib/ui';
import { Dialog } from './dialog';
import { EmptyState, ErrorState, LoadingRows } from './states';

export type PickerItem = PictureThumbProps & { id: string };

export type PictureThumbProps = {
  thumbnailUrl: string;
  alt: string;
  /** Shown whole on a middle grey, so white and navy logos are both visible. */
  isLogo?: boolean;
};
export function PictureThumb({ thumbnailUrl, alt, isLogo = false }: PictureThumbProps) {
  return (
    <img
      src={thumbnailUrl}
      alt={alt}
      loading="lazy"
      className={cn(
        'aspect-3/2 w-full',
        isLogo ? 'bg-steel-400 object-contain p-4' : 'bg-muted object-cover',
      )}
    />
  );
}

/** Chooses one picture. The library gives it the pictures, the search and the pages. */
export function MediaPicker({
  trigger,
  items,
  status,
  selectedId,
  onSelect,
  onRetry,
  toolbar,
  footer,
}: {
  trigger: ReactNode;
  items: readonly PickerItem[];
  status: 'loading' | 'ready' | 'failed';
  selectedId?: string;
  onSelect: (item: PickerItem) => void;
  onRetry: () => void;
  toolbar?: ReactNode;
  footer?: ReactNode;
}) {
  const labels = useUiLabels();
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      trigger={trigger}
      title={labels.chooseImage}
      size="large"
      open={open}
      onOpenChange={setOpen}
    >
      {toolbar && <div className="mb-4">{toolbar}</div>}
      {status === 'loading' && <LoadingRows />}
      {status === 'failed' && <ErrorState onRetry={onRetry} />}
      {status === 'ready' && items.length === 0 && (
        <EmptyState icon={ImageIcon} title={labels.noImages} />
      )}
      {status === 'ready' && items.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">
          {items.map((item) => {
            const selected = item.id === selectedId;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onSelect(item);
                    setOpen(false);
                  }}
                  className={cn(
                    'relative block w-full overflow-hidden rounded-md border hover:border-foreground',
                    selected && 'border-foreground ring-2 ring-foreground',
                  )}
                >
                  <PictureThumb {...item} />
                  {selected && (
                    <span className="absolute end-2 top-2 rounded-sm bg-foreground p-1 text-background">
                      <Check aria-hidden className="size-4" />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {footer}
    </Dialog>
  );
}
