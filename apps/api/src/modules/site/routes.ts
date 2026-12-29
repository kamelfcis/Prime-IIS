import { sitePreviewQuerySchema, siteQuerySchema } from '@prime/shared';
import { route, type Route } from '../../http/routes';
import type { ModuleContext } from '../index';
import { buildSnapshot } from './snapshot';

export const siteRoutes = ({ db, library }: ModuleContext): Route[] => [
  route('public', 'get', '/site', async ({ req, res }) => {
    const { language } = siteQuerySchema.parse(req.query);
    const snapshot = await buildSnapshot({ db, library, log: req.log, language });
    // A change is visible after half a minute at most
    res.setHeader('Cache-Control', 'public, max-age=30');
    return snapshot;
  }),

  /** The published content in another template. It changes nothing. */
  route('templates.activate', 'get', '/site/preview', ({ req }) => {
    const { language, template } = sitePreviewQuerySchema.parse(req.query);
    return buildSnapshot({ db, library, log: req.log, language, template });
  }),
];
