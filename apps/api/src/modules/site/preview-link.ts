import { TEMPLATE_IDS, type PreviewLink, type TemplateId } from '@prime/shared';
import { timingSafeEqual } from 'node:crypto';
import { HttpError } from '../../http/errors';

const MINUTES = 30;
type Preview = { template: TemplateId; draft: boolean };
type Hash = (value: string) => string;
const sign = (hash: Hash, payload: string) => hash(`website-preview:${payload}`);

/** A link that shows one template to anyone who has it, and stops working by itself. */
export function createPreviewLink(hash: Hash, { template, draft }: Preview): PreviewLink {
  const expires = Date.now() + MINUTES * 60_000;
  const payload = `${template}.${draft ? 'draft' : 'published'}.${expires}`;
  return {
    token: `${payload}.${sign(hash, payload)}`,
    expiresAt: new Date(expires).toISOString(),
  };
}

/** What a valid link shows. */
export function readPreviewLink(hash: Hash, token: string): Preview {
  const [id, mode, expires = '', signature = ''] = token.split('.');
  const template = TEMPLATE_IDS.find((known) => known === id);
  const expected = Buffer.from(sign(hash, `${id}.${mode}.${expires}`));
  const given = Buffer.from(signature);
  const isValid = given.length === expected.length && timingSafeEqual(given, expected);
  if (!template || !isValid || !(Number(expires) > Date.now())) {
    throw new HttpError('forbidden', 'This preview link is not valid any more');
  }
  return { template, draft: mode === 'draft' };
}
