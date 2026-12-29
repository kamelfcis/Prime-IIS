import { randomBytes } from 'node:crypto';
import { DEFAULT_DATABASE_URL } from '@prime/database';
import { z } from 'zod';

/** True for "https://www.example.com", false for wildcards, paths and a slash at the end. */
function isWebOrigin(value: string): boolean {
  return /^https?:\/\//.test(value) && URL.canParse(value) && new URL(value).origin === value;
}

const origin = z.string().refine(isWebOrigin, {
  message: 'must hold web addresses only, like https://www.example.com',
});

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z
      .string()
      .regex(/^(file:.+|libsql:\/\/[^/?#]+)$/, 'must be file:… or libsql://…, without options')
      .default(DEFAULT_DATABASE_URL),
    DATABASE_AUTH_TOKEN: z.string().optional(),
    // An empty line in .env counts as "not set"
    HASH_SECRET: z.preprocess(
      (value) => value || undefined,
      z.string().min(32, 'must have at least 32 characters').optional(),
    ),
    WEB_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean),
      )
      .pipe(z.array(origin)),
  })
  .superRefine((env, ctx) => {
    const isFile = env.DATABASE_URL.startsWith('file:');
    if (!isFile && !env.DATABASE_AUTH_TOKEN) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_AUTH_TOKEN'],
        message: 'is required for a remote database',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    if (isFile) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'must be the Turso address in production',
      });
    }
    if (!env.HASH_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['HASH_SECRET'], message: 'is required in production' });
    }
    if (env.WEB_ORIGINS.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGINS'],
        message: 'is required in production',
      });
    }
    if (env.WEB_ORIGINS.some((value) => !value.startsWith('https://'))) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGINS'],
        message: 'must use https in production',
      });
    }
  });

export type Config = {
  env: 'development' | 'test' | 'production';
  host: string;
  port: number;
  logLevel: string;
  webOrigins: string[];
  /** Turns visitor addresses into codes that nobody can turn back. */
  hashSecret: string;
  database: { url: string; authToken?: string | undefined };
};

/** Reads settings from the environment. The error names the settings, never their values. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  ${String(issue.path[0])}: ${issue.message}`,
    );
    throw new Error(`Invalid settings:\n${lines.join('\n')}`);
  }
  const { data } = result;
  return {
    env: data.NODE_ENV,
    host: data.HOST,
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    webOrigins: data.WEB_ORIGINS,
    // Without one, a new secret per start is enough for development
    hashSecret: data.HASH_SECRET ?? randomBytes(32).toString('hex'),
    database: { url: data.DATABASE_URL, authToken: data.DATABASE_AUTH_TOKEN },
  };
}
