import { Tooltip as Radix } from 'radix-ui';
import type { ReactNode } from 'react';

/** For short extra help. The trigger needs its own accessible name. */
export function Tooltip({
  label,
  side = 'top',
  disabled = false,
  children,
}: {
  label: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  disabled?: boolean;
  children: ReactNode;
}) {
  if (disabled) return <>{children}</>;
  return (
    // Its own provider, so that the website, which has no tooltips, does not download them
    <Radix.Provider delayDuration={200}>
      <Radix.Root>
        <Radix.Trigger asChild>{children}</Radix.Trigger>
        <Radix.Portal>
          <Radix.Content
            side={side}
            sideOffset={8}
            className="z-(--layer-popover) max-w-64 rounded-md bg-navy-900 px-3 py-2 text-caption text-white shadow-lg data-[state=delayed-open]:animate-fade-in"
          >
            {label}
            <Radix.Arrow className="fill-navy-900" />
          </Radix.Content>
        </Radix.Portal>
      </Radix.Root>
    </Radix.Provider>
  );
}
