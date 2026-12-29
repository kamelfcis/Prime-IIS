import { AlertDialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { useUiLabels } from '../lib/ui';
import { Button } from './button';

/**
 * Asks before something that cannot be undone. Stays open while onConfirm runs,
 * and shows the error if it fails.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  failedMessage,
  destructive = true,
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  /** Says what will happen, such as "Delete service". Never just "OK". */
  confirmLabel: string;
  failedMessage: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const labels = useUiLabels();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');

  async function confirm() {
    setState('working');
    try {
      await onConfirm();
      setOpen(false);
      setState('idle');
    } catch {
      setState('failed');
    }
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (state === 'working') return;
        setOpen(next);
        setState('idle');
      }}
    >
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-(--layer-overlay) bg-overlay data-[state=open]:animate-fade-in" />
        <AlertDialog.Content className="fixed inset-0 z-(--layer-dialog) m-auto h-fit max-h-[calc(100dvh-32px)] w-[min(460px,calc(100vw-32px))] overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-lg outline-none data-[state=open]:animate-rise-in">
          <AlertDialog.Title className="text-[20px] leading-tight font-semibold">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-small text-muted-foreground">
            {description}
          </AlertDialog.Description>
          {state === 'failed' && (
            <p role="alert" className="mt-3 text-small font-medium text-destructive">
              {failedMessage}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3 max-md:*:flex-1">
            <AlertDialog.Cancel asChild>
              <Button disabled={state === 'working'}>{labels.cancel}</Button>
            </AlertDialog.Cancel>
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              loading={state === 'working'}
              onClick={() => void confirm()}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
