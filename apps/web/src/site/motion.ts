import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';
import { goToSection, wantsStillness } from './sections';

const EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** Neighbours follow each other, but a long list must not keep anyone waiting. */
const STEP = 80;
const LONGEST_WAIT = 400;

/** The parts of a section that arrive one after the other: columns, tiles and rows. */
function partsOf(element: Element): Element[] {
  const isList = element instanceof HTMLUListElement || element instanceof HTMLOListElement;
  if (isList) return [...element.children];
  const isColumns =
    element instanceof HTMLDivElement && getComputedStyle(element).display === 'grid';
  return isColumns ? [...element.children].flatMap(partsOf) : [element];
}

function arrival(part: Element): Animation {
  const isPicture = part instanceof HTMLImageElement;
  const animation = part.animate(
    isPicture
      ? { clipPath: ['inset(100% 0 0 0)', 'inset(0)'], scale: ['1.06', '1'] }
      : { opacity: [0, 1], translate: ['0 36px', '0 0'] },
    // Afterwards nothing of the animation stays on the element
    { duration: isPicture ? 1200 : 900, easing: EASING, fill: 'backwards' },
  );
  animation.pause();
  return animation;
}

/**
 * Sections below the first screen arrive while someone scrolls to them. The page itself is complete
 * and visible: only a running script hides a part, and only one that nobody can see yet.
 */
export function useArrivals(content: unknown): void {
  useEffect(() => {
    if (wantsStillness()) return;
    const waiting = new Map<Element, Animation>();
    for (const inner of document.querySelectorAll('main section[id] > div')) {
      for (const part of [...inner.children].flatMap(partsOf)) {
        const { top, height } = part.getBoundingClientRect();
        if (height && top >= window.innerHeight) waiting.set(part, arrival(part));
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const arrived = entries.filter(({ isIntersecting }) => isIntersecting);
        arrived.forEach(({ target }, index) => {
          const animation = waiting.get(target);
          animation?.effect?.updateTiming({ delay: Math.min(index * STEP, LONGEST_WAIT) });
          animation?.play();
          waiting.delete(target);
          observer.unobserve(target);
        });
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    for (const part of waiting.keys()) observer.observe(part);

    const animations = [...waiting.values()];
    /** Paper has no scrolling, and the setting can change at any time. */
    function showAll() {
      observer.disconnect();
      for (const animation of animations) animation.cancel();
      waiting.clear();
    }
    /** Safari loses the way to an element that gets the focus while its section still moves. */
    function onKey({ key }: KeyboardEvent) {
      if (key === 'Tab') showAll();
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    window.addEventListener('beforeprint', showAll);
    window.addEventListener('keydown', onKey);
    still.addEventListener('change', showAll);
    return () => {
      window.removeEventListener('beforeprint', showAll);
      window.removeEventListener('keydown', onKey);
      still.removeEventListener('change', showAll);
      showAll();
    };
  }, [content]);
}

/**
 * Glides to a section of the same page. A new page and the back button still appear at once.
 * Has to stand before ScrollRestoration, which does the scrolling.
 */
export function GlideToSections() {
  const location = useLocation();
  const type = useNavigationType();
  const [previous, setPrevious] = useState(location);
  const [glides, setGlides] = useState(false);
  if (previous !== location) {
    setPrevious(location);
    setGlides(
      type !== NavigationType.Pop && previous.pathname === location.pathname && !!location.hash,
    );
  }

  useLayoutEffect(() => {
    if (!glides) return;
    document.documentElement.style.scrollBehavior = 'smooth';
    goToSection(location.hash.slice(1));
  }, [glides, location]);
  // Only for this one movement
  useEffect(() => {
    document.documentElement.style.scrollBehavior = '';
  }, [location]);
  return null;
}

/** Looks again after every movement of the page, at most once for each picture on the screen. */
function useWhileScrolling<T>(look: () => T, start: T): T {
  const [found, setFound] = useState(start);
  const latest = useRef(look);
  useEffect(() => {
    latest.current = look;
  });
  useEffect(() => {
    let frame = 0;
    const plan = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setFound(latest.current());
      });
    };
    plan();
    window.addEventListener('scroll', plan, { passive: true });
    return () => {
      window.removeEventListener('scroll', plan);
      cancelAnimationFrame(frame);
    };
  }, []);
  return found;
}
const boxOf = (id: string) => document.getElementById(id)?.getBoundingClientRect();

/** The section that is being read, for the menu. */
export function useCurrentSection(ids: readonly string[]): string | undefined {
  return useWhileScrolling<string | undefined>(() => {
    const line = window.innerHeight * 0.4;
    // The dashboard decides the order of the sections, so the menu does not know it
    return ids.find((id) => {
      const box = boxOf(id);
      return box && box.top <= line && box.bottom > line;
    });
  }, undefined);
}

/** True between the end of the first screen and the given section. */
export function useIsBetween(id: string): boolean {
  return useWhileScrolling(
    () =>
      window.scrollY > window.innerHeight * 0.6 && (boxOf(id)?.top ?? 0) > window.innerHeight * 0.9,
    false,
  );
}
