import { connect } from '../src/index';
import { databaseRules } from './rules';

// Runs only in the "Turso" workflow. It erases the database first.
const url = process.env.TURSO_TEST_URL ?? '';
const authToken = process.env.TURSO_TEST_TOKEN ?? '';

if (!new URL(url).hostname.startsWith('primeiis-test-')) {
  throw new Error('This test erases its database, so the name must be primeiis-test');
}

const connection = await connect({ url, authToken });
const { rows } = await connection.client.execute(
  "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like 'libsql_%' and name not like '_litestream%'",
);
// "migrate" switches foreign keys off for these statements only
await connection.client.migrate(rows.map((row) => `drop table "${String(row.name)}"`));
connection.close();

databaseRules('real Turso database', () => ({ url, authToken }));
