import { randomUUID } from 'node:crypto';
import { describeError } from '@prime/database';
import cors from 'cors';
import express, { type Express, type Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Config } from './config';
import { errorHandler, notFound } from './http/errors';
import { checkOrigin } from './http/origin';
import { createRouter, type FindUser, type Route } from './http/routes';
import { healthRoutes, type ReadinessCheck } from './modules/health/routes';

export type AppDependencies = {
  config: Pick<Config, 'webOrigins'>;
  logger: Logger;
  readinessChecks?: Record<string, ReadinessCheck>;
  /** Everything under /v1. Each route states who may use it. */
  routes?: readonly Route[];
  findUser?: FindUser;
  /** Serves local files during development. */
  files?: Router;
};

export function createApp({
  config,
  logger,
  readinessChecks = {},
  routes = [],
  findUser = async () => null,
  files,
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  // Only the tunnel on this machine may state the visitor's address
  app.set('trust proxy', 'loopback');

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
      // Otherwise pino-http writes errors in its own way first, with all the values of a query
      wrapSerializers: false,
      serializers: {
        err: describeError,
        // Without the query string, which can hold personal data
        req: (req: { id: unknown; method: string; originalUrl: string }) => ({
          id: req.id,
          method: req.method,
          path: req.originalUrl.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(
    cors({
      origin: config.webOrigins,
      credentials: true,
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  );
  app.use(checkOrigin(config.webOrigins));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRoutes(readinessChecks));
  if (files) app.use(files);
  app.use('/v1', createRouter(routes, findUser));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
