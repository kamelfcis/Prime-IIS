// Builds one file with everything the server needs: the API, the website's pages and the npm
// packages for Windows. The server itself never builds anything.
//
//   node scripts/release.mjs                      for the Windows server
//   node scripts/release.mjs --platform linux     to try a release on this computer
//
// VITE_API_URL is the public address of the API and becomes a part of the website.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const { values } = parseArgs({
  options: { platform: { type: 'string', default: 'win32' }, draft: { type: 'boolean' } },
});
const apiUrl = process.env.VITE_API_URL ?? '';
if (!/^https:\/\/[^/]+$/.test(apiUrl)) {
  throw new Error('Set VITE_API_URL to the public address of the API');
}
const run = (command, args, options = {}) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit', ...options });
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

// A release must be traceable to one commit
if (git('status', '--porcelain') && !values.draft) {
  throw new Error('There are changes without a commit. Add --draft for a trial');
}
const commit = git('rev-parse', 'HEAD');
const committed = git('show', '-s', '--format=%cd', '--date=format-local:%Y%m%d-%H%M', 'HEAD');
const name = `prime-iis-${committed}-${commit.slice(0, 7)}`;

const out = path.join(root, 'build');
const folder = path.join(out, name);
rmSync(out, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });

run('pnpm', ['--filter', '@prime/web', '--filter', '@prime/api', 'run', 'build']);

// Only the API's own packages, in the versions of the lock file
const install = path.join(out, 'install');
mkdirSync(install);
run('pnpm', [
  '--filter',
  '@prime/api',
  '--prod',
  `--os=${values.platform}`,
  '--cpu=x64',
  ...(values.platform === 'linux' ? ['--libc=glibc'] : []),
  // Plain folders: a zip file cannot hold links
  '--config.node-linker=hoisted',
  '--config.inject-workspace-packages=true',
  '--config.dedupe-injected-deps=false',
  'deploy',
  path.join(install, 'api'),
]);
cpSync(path.join(install, 'api/node_modules'), path.join(folder, 'node_modules'), {
  recursive: true,
  // Links, and files that only developers read
  filter: (source) =>
    !/node_modules\/(\.bin|\.pnpm|\.modules\.yaml|\.pnpm-workspace)/.test(source) &&
    !/\.(map|md|d\.[cm]?ts)$/.test(source),
});
rmSync(install, { recursive: true });
cpSync(path.join(root, 'apps/api/dist'), path.join(folder, 'dist'), { recursive: true });
cpSync(path.join(root, 'apps/web/dist-render'), path.join(folder, 'website'), { recursive: true });
cpSync(path.join(root, 'deploy/windows'), path.join(folder, 'server'), { recursive: true });
writeFileSync(path.join(folder, 'package.json'), '{ "private": true, "type": "module" }\n');
writeFileSync(
  path.join(folder, 'release.json'),
  `${JSON.stringify({ name, commit, apiUrl, platform: values.platform }, null, 2)}\n`,
);

const native = readdirSync(path.join(folder, 'node_modules/@libsql'));
if (!native.some((entry) => entry.startsWith(values.platform))) {
  throw new Error(`The packages for ${values.platform} are missing`);
}
if (existsSync(path.join(folder, '.env'))) throw new Error('A release must not hold settings');

run('zip', ['-q', '-r', '-9', `${name}.zip`, name], { cwd: out });
const file = path.join(out, `${name}.zip`);
const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
writeFileSync(`${file}.sha256`, `${hash}  ${name}.zip\n`);
console.log(`${file}\nSHA-256 ${hash}`);
