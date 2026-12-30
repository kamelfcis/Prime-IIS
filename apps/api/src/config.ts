import { randomBytes } from 'node:crypto';
import { DEFAULT_DATABASE_URL } from '@prime/database';
import { z } from 'zod';
import type { EmailSettings } from './modules/emails/resend';
import type { StorageSettings } from './storage';

/** True for "https://www.example.com", false for wildcards, paths and a slash at the end. */
function isWebOrigin(value: string): boolean {
  return /^https?:\/\//.test(value) && URL.canParse(value) && new URL(value).origin === value;
}

const origin = z.string().refine(isWebOrigin, {
  message: 'must hold web addresses only, like https://www.example.com',
});

/** An empty line in .env counts as "not set". */
const optional = (value: z.ZodString) =>
  z.preprocess((given) => given || undefined, value.optional());
const bucket = z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, 'is not a bucket name');
const R2_SETTINGS = {
  R2_ACCOUNT_ID: optional(
    z.string().regex(/^[0-9a-f]{32}$/, 'must be the 32 characters of the account id'),
  ),
  R2_ACCESS_KEY_ID: optional(z.string()),
  R2_SECRET_ACCESS_KEY: optional(z.string()),
  R2_PUBLIC_BUCKET: optional(bucket),
  R2_PRIVATE_BUCKET: optional(bucket),
  R2_SITE_BUCKET: optional(bucket),
  R2_PUBLIC_BASE_URL: optional(
    z.string().regex(/^https:\/\/[^/?#]+$/, 'must look like https://assets.example.com'),
  ),
};
const R2_NAMES = Object.keys(R2_SETTINGS) as (keyof typeof R2_SETTINGS)[];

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
    WEBSITE_DIR: z.string().min(1).default('./apps/web/dist-render'),
    STORAGE_DIR: z.string().min(1).default('./apps/api/data/storage'),
    ...R2_SETTINGS,
    // Sending emails through Resend
    RESEND_API_KEY: optional(z.string().regex(/^re_\w+$/, 'is not a Resend key')),
    EMAIL_FROM: optional(
      z
        .string()
        .regex(
          /^[^<>]+ <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$/,
          'must look like Name <mail@example.com>',
        ),
    ),
    EMAIL_ALLOWED: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((part) => part.trim().toLowerCase())
          .filter(Boolean),
      ),
    // Chrome or Chromium, for PDF files
    CHROMIUM_PATH: optional(z.string()),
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
    if (env.RESEND_API_KEY && !env.EMAIL_FROM) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_FROM'],
        message: 'is required for sending emails',
      });
    }
    // All or nothing: half a set would only fail at the first upload
    if (env.NODE_ENV === 'production' || R2_NAMES.some((name) => env[name])) {
      for (const name of R2_NAMES.filter((item) => !env[item])) {
        ctx.addIssue({ code: 'custom', path: [name], message: 'is required for R2' });
      }
      const others = {
        R2_PRIVATE_BUCKET: env.R2_PUBLIC_BUCKET,
        R2_SITE_BUCKET: env.R2_PUBLIC_BUCKET,
      };
      for (const [name, other] of Object.entries(others)) {
        if (other && env[name as keyof typeof others] === other) {
          ctx.addIssue({ code: 'custom', path: [name], message: 'must not be the public bucket' });
        }
      }
      if (env.R2_SITE_BUCKET && env.R2_SITE_BUCKET === env.R2_PRIVATE_BUCKET) {
        ctx.addIssue({
          code: 'custom',
          path: ['R2_SITE_BUCKET'],
          message: 'must not be the private bucket',
        });
      }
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
  storage: StorageSettings;
  /** Holds render.js, which draws the finished pages. */
  websiteDir: string;
  /** The browser that makes PDF files, if there is one. */
  chromiumPath: string | null;
  /** Null until the provider is connected. */
  email: EmailSettings | null;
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
    storage: data.R2_ACCOUNT_ID
      ? {
          kind: 'r2',
          accountId: data.R2_ACCOUNT_ID,
          accessKeyId: data.R2_ACCESS_KEY_ID ?? '',
          secretAccessKey: data.R2_SECRET_ACCESS_KEY ?? '',
          publicBucket: data.R2_PUBLIC_BUCKET ?? '',
          privateBucket: data.R2_PRIVATE_BUCKET ?? '',
          siteBucket: data.R2_SITE_BUCKET ?? '',
          publicBaseUrl: data.R2_PUBLIC_BASE_URL ?? '',
        }
      : { kind: 'local', folder: data.STORAGE_DIR, baseUrl: `http://localhost:${data.PORT}` },
    websiteDir: data.WEBSITE_DIR,
    chromiumPath: data.CHROMIUM_PATH ?? null,
    email:
      data.RESEND_API_KEY && data.EMAIL_FROM
        ? {
            apiKey: data.RESEND_API_KEY,
            from: data.EMAIL_FROM,
            // Tests and development must never write to real customers
            allowed: data.NODE_ENV === 'production' ? null : data.EMAIL_ALLOWED,
          }
        : null,
    database: { url: data.DATABASE_URL, authToken: data.DATABASE_AUTH_TOKEN },
  };
}
