import { connect, pendingMigrations, runMigrations, type Connection } from '@prime/database';
import { createApp } from './app';
import { loadConfig, type Config } from './config';
import { createLogger } from './logger';
import { createModules } from './modules';
import { createResend } from './modules/emails/resend';
import { loadRenderer } from './modules/site/renderer';
import { createPrinter } from './print/printer';
import { createStore } from './storage';

const SHUTDOWN_LIMIT_MS = 10_000;

function readConfig(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}

const config = readConfig();
const logger = createLogger(config.logLevel);

/** A local file is brought up to date by itself. Turso changes only through "pnpm db migrate". */
async function openDatabase(): Promise<Connection> {
  const connection = await connect(config.database);
  if (connection.isLocal) await runMigrations(connection);
  const pending = await pendingMigrations(connection);
  if (pending.length) throw new Error(`The database needs migrations: ${pending.join(', ')}`);
  return connection;
}

const database = await openDatabase().catch((err: unknown) => {
  logger.fatal({ err }, 'the database is not usable');
  process.exit(1);
});

const store = createStore(config.storage);
const renderer = await loadRenderer(config.websiteDir);
if (!renderer) {
  if (config.env === 'production') {
    logger.fatal({ folder: config.websiteDir }, 'the built website is missing');
    process.exit(1);
  }
  logger.warn('the website is not built, so it reads its content from the API');
}
const printer = config.chromiumPath ? createPrinter(config.chromiumPath) : null;
if (!printer) logger.warn('CHROMIUM_PATH is not set, so no PDF files can be made');
if (!config.email) logger.warn('RESEND_API_KEY is not set, so no emails are sent');
const { website, mailer, ...modules } = createModules({
  db: database.db,
  store,
  renderer,
  printer,
  email: config.email && { settings: config.email, send: createResend(config.email) },
  logger,
  hashSecret: config.hashSecret,
  secureCookie: config.env === 'production',
});
const app = createApp({
  config,
  logger,
  ...modules,
  ...(store.router ? { files: store.router } : {}),
  readinessChecks: {
    storage: store.check,
    database: async () => {
      await database.client.execute('select 1');
    },
  },
});

const server = app.listen(config.port, config.host, (error?: Error) => {
  if (error) {
    logger.fatal({ err: error }, 'could not start');
    process.exit(1);
  }
  logger.info({ host: config.host, port: config.port }, 'API is running');
  website.start();
  mailer.start();
});

let stopping = false;
function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'stopping');
  setTimeout(() => {
    logger.error('open requests did not finish in time');
    process.exit(1);
  }, SHUTDOWN_LIMIT_MS).unref();
  server.close(() => {
    mailer.stop();
    void Promise.all([website.settled(), mailer.settled(), printer?.close()]).then(() => {
      database.close();
      process.exit(0);
    });
  });
  server.closeIdleConnections();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
// Ctrl+Break, which Windows service managers send
process.on('SIGBREAK', stop);
