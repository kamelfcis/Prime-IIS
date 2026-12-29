import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type Express, type Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Config } from './config';
import { errorHandler, notFound } from './http/errors';
import { checkOrigin } from './http/origin';
import { healthRoutes, type ReadinessCheck } from './modules/health/routes';

export type AppDependencies = {
  config: Pick<Config, 'webOrigins'>;
  logger: Logger;
  readinessChecks?: Record<string, ReadinessCheck>;
  /** Routes under /v1. Each module adds its own from Phase 04 on. */
  v1?: Router;
};

export function createApp({
  config,
  logger,
  readinessChecks = {},
  v1 = express.Router(),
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
      serializers: {
        // Without the query string, which can hold personal data
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          path: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: config.webOrigins, credentials: true, exposedHeaders: ['X-Request-Id'] }));
  app.use(checkOrigin(config.webOrigins));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRoutes(readinessChecks));
  app.use('/v1', v1);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
