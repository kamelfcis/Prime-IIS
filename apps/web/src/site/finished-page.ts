import type { SiteSnapshot } from '@prime/shared';

export const DATA_ID = 'site-data';
type FinishedPage = { path: string; site: SiteSnapshot };

/** The content inside a page that the server drew, or null for an empty page. */
export function readFinishedPage(): FinishedPage | null {
  const text = document.getElementById(DATA_ID)?.textContent;
  return text ? (JSON.parse(text) as FinishedPage) : null;
}
/** The server draws the same links, so this changes only what a click does. */
export const isFinishedPage = () =>
  typeof document !== 'undefined' && document.getElementById(DATA_ID) !== null;

/** Safe inside a script element: no text can close it. */
export const embed = (page: FinishedPage) => JSON.stringify(page).replace(/</g, '\\u003c');
