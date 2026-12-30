import { useEffect, useRef, type RefObject } from 'react';
import { useLocation } from 'react-router';

/** Moves focus to the new page after a link, so screen readers and keyboards start there. */
export function useFocusOnNavigation(target: RefObject<HTMLElement | null>, isReady = true): void {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    // Without the page there is nothing to focus yet
    if (!isReady || previous.current === pathname) return;
    previous.current = pathname;
    target.current?.focus({ preventScroll: true });
  }, [isReady, pathname, target]);
}
