import { createHmac } from 'node:crypto';
import type { Database } from '@prime/database';
import type { Request } from 'express';
import type { Logger } from 'pino';
import { networkOf } from '../http/address';
import type { FindUser, Route } from '../http/routes';
import { auditRoutes } from './audit/routes';
import type { AuditOrigin } from './audit/write';
import { authRoutes } from './auth/routes';
import { createSessions, type Sessions } from './auth/sessions';
import type { Printer } from '../print/printer';
import type { ObjectStore } from '../storage';
import { employeeRoutes } from './employees/routes';
import { inquiryRoutes } from './inquiries/routes';
import { profileRequestRoutes } from './profiles/requests';
import { profileRoutes } from './profiles/routes';
import { quotationRoutes } from './quotations/routes';
import { createLibrary, type Library } from './media/library';
import { itemRoutes } from './content/items';
import { overviewRoutes } from './content/overview';
import { settingsRoutes } from './content/settings';
import { textRoutes } from './content/texts';
import { mediaRoutes } from './media/routes';
import type { SiteRenderer } from './site/renderer';
import { siteRoutes } from './site/routes';
import { createWebsite, type Website } from './site/website';
import { userRoutes } from './users/routes';

export type ModuleSettings = {
  db: Database;
  store: ObjectStore;
  /** Draws the finished pages. Without it, the website reads its content from the API. */
  renderer?: SiteRenderer | null;
  logger: Pick<Logger, 'error' | 'info'>;
  /** Makes PDF files. Without it, everything else still works. */
  printer?: Printer | null;
  hashSecret: string;
  secureCookie: boolean;
};
export type ModuleContext = {
  db: Database;
  sessions: Sessions;
  store: ObjectStore;
  library: Library;
  website: Website;
  printer: Printer | null;
  /** For values we must recognise again but do not want to read, such as addresses. */
  hash: (value: string) => string;
  ipHashOf: (req: Request) => string;
  originOf: (req: Request, actorId: string | null) => AuditOrigin;
};

/** Every module of the API. New modules add their routes here. */
export function createModules({
  db,
  store,
  renderer = null,
  printer = null,
  logger,
  hashSecret,
  secureCookie,
}: ModuleSettings): {
  website: Website;
  routes: Route[];
  findUser: FindUser;
} {
  const hash = (value: string) => createHmac('sha256', hashSecret).update(value).digest('hex');
  const ipHashOf = (req: Request) => hash(networkOf(req.ip));
  const sessions = createSessions({ db, secureCookie });
  const library = createLibrary({ db, store });
  const website = createWebsite({ db, library, store, renderer, log: logger });
  const context: ModuleContext = {
    db,
    sessions,
    store,
    library,
    website,
    printer,
    hash,
    ipHashOf,
    originOf: (req, actorId) => ({
      actorId,
      ipHash: ipHashOf(req),
      requestId: String(req.id),
    }),
  };
  return {
    website,
    routes: [
      ...authRoutes(context),
      ...userRoutes(context),
      ...mediaRoutes(context),
      ...auditRoutes(context),
      ...overviewRoutes(context),
      ...itemRoutes(context),
      ...textRoutes(context),
      ...settingsRoutes(context),
      ...siteRoutes(context),
      ...inquiryRoutes(context),
      ...quotationRoutes(context),
      ...employeeRoutes(context),
      ...profileRoutes(context),
      ...profileRequestRoutes(context),
    ],
    findUser: sessions.findUser,
  };
}
