import { createHmac } from 'node:crypto';
import type { Database } from '@prime/database';
import type { Request } from 'express';
import { networkOf } from '../http/address';
import type { FindUser, Route } from '../http/routes';
import { auditRoutes } from './audit/routes';
import type { AuditOrigin } from './audit/write';
import { authRoutes } from './auth/routes';
import { createSessions, type Sessions } from './auth/sessions';
import type { ObjectStore } from '../storage';
import { createLibrary, type Library } from './media/library';
import { mediaRoutes } from './media/routes';
import { siteRoutes } from './site/routes';
import { userRoutes } from './users/routes';

export type ModuleSettings = {
  db: Database;
  store: ObjectStore;
  hashSecret: string;
  secureCookie: boolean;
};
export type ModuleContext = {
  db: Database;
  sessions: Sessions;
  store: ObjectStore;
  library: Library;
  /** For values we must recognise again but do not want to read, such as addresses. */
  hash: (value: string) => string;
  ipHashOf: (req: Request) => string;
  originOf: (req: Request, actorId: string | null) => AuditOrigin;
};

/** Every module of the API. New modules add their routes here. */
export function createModules({ db, store, hashSecret, secureCookie }: ModuleSettings): {
  routes: Route[];
  findUser: FindUser;
} {
  const hash = (value: string) => createHmac('sha256', hashSecret).update(value).digest('hex');
  const ipHashOf = (req: Request) => hash(networkOf(req.ip));
  const sessions = createSessions({ db, secureCookie });
  const context: ModuleContext = {
    db,
    sessions,
    store,
    library: createLibrary({ db, store }),
    hash,
    ipHashOf,
    originOf: (req, actorId) => ({
      actorId,
      ipHash: ipHashOf(req),
      requestId: String(req.id),
    }),
  };
  return {
    routes: [
      ...authRoutes(context),
      ...userRoutes(context),
      ...mediaRoutes(context),
      ...auditRoutes(context),
      ...siteRoutes(context),
    ],
    findUser: sessions.findUser,
  };
}
