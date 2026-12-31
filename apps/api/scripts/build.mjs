import { cpSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

rmSync(new URL('../dist', import.meta.url), { recursive: true, force: true });
await build({
  absWorkingDir: root,
  entryPoints: {
    server: 'src/server.ts',
    owner: 'src/owner.ts',
    media: 'src/media.ts',
    db: '../../packages/database/src/cli.ts',
  },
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

// Fonts and logo of the printed documents
for (const [folder, pattern] of [
  ['../../../packages/design-system/src/styles/fonts/', /^(barlow|ibm).*-normal\.woff2$/],
  ['../../web/src/assets/', /\.(svg|webp)$/],
]) {
  const from = new URL(folder, import.meta.url);
  for (const name of readdirSync(from).filter((file) => pattern.test(file))) {
    cpSync(new URL(name, from), new URL(`../dist/print/${name}`, import.meta.url));
  }
}

// The API compares the database with these when it starts
cpSync(
  new URL('../../../packages/database/migrations', import.meta.url),
  new URL('../dist/migrations', import.meta.url),
  { recursive: true },
);
