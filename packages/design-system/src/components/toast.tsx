import { directionOf } from '@prime/shared';
import { Toaster as Sonner } from 'sonner';
import { useUiLabels, useUiLanguage } from '../lib/ui';

export { toast } from 'sonner';

/** Put one on each page. Errors stay longer, because they need an action. */
export function Toaster() {
  const labels = useUiLabels();
  return (
    <Sonner
      dir={directionOf(useUiLanguage())}
      position="bottom-center"
      containerAriaLabel={labels.notifications}
      style={{ zIndex: 'var(--layer-toast)' }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: labels.close,
        classNames: {
          toast:
            'flex w-[min(420px,calc(100vw-32px))] items-center gap-3 rounded-md bg-navy-900 px-4 py-3 font-sans text-small font-medium text-white shadow-lg',
          title: 'flex-1',
          description: 'text-navy-200',
          error: 'border-s-4 border-orange-500',
          actionButton: 'min-h-(--touch) shrink-0 px-2 font-semibold text-orange-400',
        },
      }}
    />
  );
}
