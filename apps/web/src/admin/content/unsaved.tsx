import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { useBlocker } from 'react-router';
import { useText, type Texts } from '../../lib/i18n';

const TEXT: Texts<{ leave: string }> = {
  ar: { leave: 'فيه تعديلات ما اتحفظتش. تسيبها وتخرج؟' },
  en: { leave: 'Some changes are not saved. Leave without them?' },
};
type Guard = { mark: (id: string, isDirty: boolean) => void };
const GuardContext = createContext<Guard | null>(null);

/** Asks before unsaved changes get lost. Once for the whole dashboard: a router allows only one. */
export function UnsavedGuard({ children }: { children: ReactNode }) {
  const { leave } = useText(TEXT);
  const dirty = useRef(new Set<string>());
  const mark = useCallback<Guard['mark']>((id, isDirty) => {
    if (isDirty) dirty.current.add(id);
    else dirty.current.delete(id);
  }, []);

  const blocker = useBlocker(() => dirty.current.size > 0);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    // A form that closes reports that itself. One that stays open keeps its protection
    if (window.confirm(leave)) blocker.proceed();
    else blocker.reset();
  }, [blocker, leave]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current.size) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return <GuardContext value={useMemo(() => ({ mark }), [mark])}>{children}</GuardContext>;
}

/** Reports unsaved changes of one form. "release" allows the next step, right after saving. */
export function useUnsaved(isDirty: boolean): { release: () => void } {
  const guard = use(GuardContext);
  const id = useId();
  useEffect(() => {
    guard?.mark(id, isDirty);
    return () => guard?.mark(id, false);
  }, [guard, id, isDirty]);
  return { release: () => guard?.mark(id, false) };
}
