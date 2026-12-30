import {
  createPreviewSchema,
  restoreTemplateSchema,
  sitePreviewQuerySchema,
  siteQuerySchema,
  switchTemplateSchema,
} from '@prime/shared';
import { route, type Route } from '../../http/routes';
import type { ModuleContext } from '../index';
import { createPreviewLink, readPreviewLink } from './preview-link';

export const siteRoutes = ({ website, hash, originOf }: ModuleContext): Route[] => [
  /** For development, and for visitors while no finished page exists. */
  route('public', 'get', '/site', async ({ req, res }) => {
    const { language } = siteQuerySchema.parse(req.query);
    const { content, active } = await website.read();
    // A change is visible after half a minute at most
    res.setHeader('Cache-Control', 'public, max-age=30');
    return content[language][active];
  }),

  /** The content in another template, or with unpublished edits. It changes nothing. */
  route('public', 'get', '/site/preview', async ({ req }) => {
    const { language, token } = sitePreviewQuerySchema.parse(req.query);
    const { template, draft } = readPreviewLink(hash, token);
    const { content } = await (draft ? website.readDraft() : website.read());
    return content[language][template];
  }),

  route('content.publish', 'get', '/website', () => website.status()),

  route('content.publish', 'post', '/website/preview-links', ({ req }) =>
    createPreviewLink(hash, createPreviewSchema.parse(req.body)),
  ),

  route('templates.activate', 'post', '/website/activate', async ({ req, user }) => {
    const { template, current } = switchTemplateSchema.parse(req.body);
    await website.change({ kind: 'activate', template, current, origin: originOf(req, user.id) });
    return website.status();
  }),

  route('templates.activate', 'post', '/website/restore', async ({ req, user }) => {
    const { current } = restoreTemplateSchema.parse(req.body);
    await website.change({ kind: 'restore', current, origin: originOf(req, user.id) });
    return website.status();
  }),

  route('content.publish', 'post', '/website/publish', async ({ req, user }) => {
    await website.change({ kind: 'publish', origin: originOf(req, user.id) });
  }),
];
