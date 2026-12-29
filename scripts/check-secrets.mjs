// Looks for keys and passwords in every file that Git tracks or would add.
// It prints the place, never the value.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const RULES = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Resend key', /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}/],
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['AWS or R2 key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['signed token', /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/],
  [
    'secret setting with a value',
    /^\s*[A-Z0-9_]*(SECRET|TOKEN|PASSWORD|ACCESS_KEY|API_KEY)[A-Z0-9_]*[ \t]*=[ \t]*['"]?[^\s'"<$#]{8,}/m,
  ],
];

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((file) => file && file !== 'pnpm-lock.yaml');

let found = 0;
for (const file of files) {
  if (/(^|\/)\.env(\.|$)/.test(file) && !file.endsWith('.env.example')) {
    console.error(`${file}: environment files must not be committed`);
    found += 1;
    continue;
  }
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) continue;
  const text = readFileSync(file, 'utf8');
  if (text.includes('\0')) continue;
  for (const [name, pattern] of RULES) {
    const match = pattern.exec(text);
    if (!match) continue;
    console.error(`${file}:${text.slice(0, match.index).split('\n').length}: looks like a ${name}`);
    found += 1;
  }
}
if (found) process.exit(1);
console.log(`No secrets found in ${files.length} files`);
