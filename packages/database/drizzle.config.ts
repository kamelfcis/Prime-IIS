import { defineConfig } from 'drizzle-kit';

// Only for "generate", which compares the schema files with the last migration
export default defineConfig({
  dialect: 'turso',
  schema: './src/schema/index.ts',
  out: './migrations',
});
