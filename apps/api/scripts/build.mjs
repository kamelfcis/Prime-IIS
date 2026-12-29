import { cpSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

rmSync(new URL('../dist', import.meta.url), { recursive: true, force: true });
await build({
  absWorkingDir: root,
  entryPoints: ['src/server.ts', 'src/owner.ts', 'src/media.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  // Workspace code is bundled. npm packages stay in node_modules.
  external: Object.keys(pkg.dependencies),
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  logLevel: 'info',
});

// The API compares the database with these when it starts
cpSync(
  new URL('../../../packages/database/migrations', import.meta.url),
  new URL('../dist/migrations', import.meta.url),
  { recursive: true },
);
