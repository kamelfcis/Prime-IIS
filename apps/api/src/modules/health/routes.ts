import type { Health, Readiness } from '@prime/shared';
import { Router } from 'express';
import { APP_VERSION } from '../../version';

/** Resolves when the dependency works, and rejects when it does not. */
export type ReadinessCheck = () => Promise<void>;

const CHECK_TIMEOUT_MS = 3000;

async function runCheck(check: ReadinessCheck): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('check timed out')), CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([check(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function healthRoutes(checks: Record<string, ReadinessCheck>): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const body: Health = {
      status: 'ok',
      version: APP_VERSION,
      uptimeSeconds: Math.floor(process.uptime()),
    };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.get('/ready', async (req, res) => {
    const results = await Promise.all(
      Object.entries(checks).map(async ([name, check]) => {
        try {
          await runCheck(check);
          return [name, 'ok'] as const;
        } catch (err) {
          req.log.error({ err, check: name }, 'readiness check failed');
          return [name, 'failed'] as const;
        }
      }),
    );
    const ready = results.every(([, result]) => result === 'ok');
    const body: Readiness = {
      status: ready ? 'ready' : 'not_ready',
      checks: Object.fromEntries(results),
    };
    res
      .status(ready ? 200 : 503)
      .set('Cache-Control', 'no-store')
      .json(body);
  });

  return router;
}
