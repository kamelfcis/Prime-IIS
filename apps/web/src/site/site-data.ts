import { CLIENT_HEADER, type DigitalCard, type Language, type SiteSnapshot } from '@prime/shared';
import { createContext, use, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

export const PREVIEW_PARAMETER = 'preview';
const BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** No right to see a preview, or anything else that went wrong. */
export type Failure = 'access' | 'loading';
/** "preview" is the token of a preview link. */
export type SiteRequest = { language: Language; preview: string | null };
/** Kept while the visitor is here, so going back or changing language is immediate. */
const loaded = new Map<string, { site: SiteSnapshot; at: number }>();
/** As long as the API allows. After that, the page asks again while it shows what it has. */
const FRESH_MS = 30_000;
const addressOf = ({ language, preview }: SiteRequest) =>
  preview
    ? `/v1/site/preview?language=${language}&token=${encodeURIComponent(preview)}`
    : `/v1/site?language=${language}`;

export const forgetSite = () => loaded.clear();
/** The content that came inside a finished page. It is the newest there is, so nobody asks again. */
export const rememberSite = (site: SiteSnapshot) =>
  loaded.set(addressOf({ language: site.language, preview: null }), { site, at: Infinity });

/** Keeps the preview when a link stays on the website. */
export function usePreviewSearch(): string {
  const token = useSearchParams()[0].get(PREVIEW_PARAMETER);
  return token ? `?${PREVIEW_PARAMETER}=${encodeURIComponent(token)}` : '';
}

/**
 * Loads the content of the website. The API has checked its shape, and leaving the checks out
 * here keeps a large library away from visitors.
 */
export function useSiteData(request: SiteRequest) {
  const address = addressOf(request);
  const isPreview = request.preview !== null;
  // The attempt is part of the state, so that "try again" starts over
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    address: string;
    site?: SiteSnapshot;
    failed?: Failure;
  }>();

  useEffect(() => {
    const known = loaded.get(address);
    if (known && Date.now() - known.at < FRESH_MS) return;
    const abort = new AbortController();
    async function load(): Promise<{ site?: SiteSnapshot; failed?: Failure }> {
      const response = await fetch(`${BASE_URL}${address}`, {
        credentials: 'include',
        signal: abort.signal,
      });
      if ([401, 403].includes(response.status)) return { failed: 'access' };
      if (!response.ok) return { failed: 'loading' };
      const site = (await response.json()) as SiteSnapshot;
      // Previews are never kept, because the right to see them can end
      if (!isPreview) loaded.set(address, { site, at: Date.now() });
      return { site };
    }
    load()
      .catch(() => ({ failed: 'loading' as const }))
      .then((answer) => {
        if (!abort.signal.aborted) setResult({ address, ...answer });
      });
    return () => abort.abort();
  }, [address, attempt, isPreview]);

  const current = result?.address === address ? result : undefined;
  return {
    site: current?.site ?? loaded.get(address)?.site ?? null,
    failed: current?.failed ?? null,
    retry() {
      setResult(undefined);
      setAttempt((count) => count + 1);
    },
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

export type FormAnswer =
  { reference: string } | { fields: Record<string, string> } | { failed: 'limit' | 'unreachable' };
/** Sends a form of the website. It never throws: every way it can end needs its own text. */
export async function sendForm(path: string, body: object): Promise<FormAnswer> {
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [CLIENT_HEADER]: 'web' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const answer = (await response.json()) as {
      reference?: string;
      error?: { fields?: Record<string, string> };
    };
    if (response.ok && answer.reference) return { reference: answer.reference };
    if (response.status === 422 && answer.error?.fields) return { fields: answer.error.fields };
    return { failed: response.status === 429 ? 'limit' : 'unreachable' };
  } catch {
    return { failed: 'unreachable' };
  }
}

/** Asks for the file behind a link from an email. Every call counts as one download. */
export async function openDocument(
  token: string,
): Promise<{ url: string } | { failed: 'ended' | 'loading' }> {
  try {
    const response = await fetch(`${BASE_URL}/v1/documents/open/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [CLIENT_HEADER]: 'web' },
      body: '{}',
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return (await response.json()) as { url: string };
    return { failed: response.status === 404 ? 'ended' : 'loading' };
  } catch {
    return { failed: 'loading' };
  }
}

/** The digital business card behind a QR code. */
export async function loadCard(
  slug: string,
): Promise<{ card: DigitalCard } | { failed: 'missing' | 'loading' }> {
  try {
    const response = await fetch(`${BASE_URL}/v1/cards/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return { card: (await response.json()) as DigitalCard };
    return { failed: response.status === 404 ? 'missing' : 'loading' };
  } catch {
    return { failed: 'loading' };
  }
}
