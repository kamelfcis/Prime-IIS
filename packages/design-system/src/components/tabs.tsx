import { Tabs as Radix } from 'radix-ui';
import type { ReactNode } from 'react';

export type Tab = { value: string; label: string; content: ReactNode };

export function Tabs({
  label,
  tabs,
  value,
  onValueChange,
}: {
  label: string;
  tabs: readonly [Tab, ...Tab[]];
  /** Only when the page decides, for example from its address. */
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const control = value !== undefined && onValueChange ? { value, onValueChange } : {};
  return (
    <Radix.Root defaultValue={tabs[0].value} {...control}>
      <Radix.List aria-label={label} className="flex overflow-x-auto border-b">
        {tabs.map((tab) => (
          <Radix.Trigger
            key={tab.value}
            value={tab.value}
            className="min-h-(--control) shrink-0 border-b-3 border-transparent px-4 text-small font-semibold text-muted-foreground -outline-offset-3 hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
          >
            {tab.label}
          </Radix.Trigger>
        ))}
      </Radix.List>
      {tabs.map((tab) => (
        <Radix.Content key={tab.value} value={tab.value} className="pt-5">
          {tab.content}
        </Radix.Content>
      ))}
    </Radix.Root>
  );
}
