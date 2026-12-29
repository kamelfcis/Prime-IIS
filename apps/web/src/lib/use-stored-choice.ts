import { useState } from 'react';

/** Remembers a harmless display choice in this browser. Never use it for business data or tokens. */
export function useStoredChoice<const T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return allowed.find((option) => option === stored) ?? fallback;
    } catch {
      return fallback;
    }
  });
  return [
    value,
    (next) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // Storage can be blocked. The choice then lasts until the page closes.
      }
    },
  ];
}
