import type { Language, SiteSnapshot, TemplateId } from '@prime/shared';
import { createContext, use, useEffect, useState } from 'react';

const BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export type SiteRequest = { language: Language; preview: TemplateId | null };
/** Kept while the visitor is here, so going back or changing language is immediate. */
const loaded = new Map<string, SiteSnapshot>();
const addressOf = ({ language, preview }: SiteRequest) =>
  preview
    ? `/v1/site/preview?language=${language}&template=${preview}`
    : `/v1/site?language=${language}`;

export const forgetSite = () => loaded.clear();

/**
 * Loads the content of the website. The API has checked its shape, and leaving the checks out
 * here keeps a large library away from visitors.
 */
export function useSiteData(request: SiteRequest) {
  const address = addressOf(request);
  // The attempt is part of the state, so that "try again" starts over
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ address: string; attempt: number; failed: boolean }>();

  useEffect(() => {
    if (loaded.has(address)) return;
    const abort = new AbortController();
    fetch(`${BASE_URL}${address}`, { credentials: 'include', signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`The API answered with status ${response.status}`);
        loaded.set(address, (await response.json()) as SiteSnapshot);
        if (!abort.signal.aborted) setResult({ address, attempt, failed: false });
      })
      .catch(() => {
        if (!abort.signal.aborted) setResult({ address, attempt, failed: true });
      });
    return () => abort.abort();
  }, [address, attempt]);

  const failed = result?.failed === true && result.address === address;
  return {
    site: loaded.get(address) ?? null,
    failed: failed && result.attempt === attempt,
    retry: () => setAttempt((count) => count + 1),
  };
}

export const SiteContext = createContext<SiteSnapshot | null>(null);
/** The content of the website. Only inside SiteLayout. */
export function useSite(): SiteSnapshot {
  const site = use(SiteContext);
  if (!site) throw new Error('useSite needs SiteLayout around it');
  return site;
}

/** "+201003575885" becomes "+20 100 357 5885". Other numbers stay as they were typed. */
export const formatPhone = (phone: string) =>
  phone.replace(/^\+20(\d{3})(\d{3})(\d{4})$/, '+20 $1 $2 $3');
export const whatsappLink = (number: string, message?: string) =>
  `https://wa.me/${number.replace(/\D/g, '')}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
