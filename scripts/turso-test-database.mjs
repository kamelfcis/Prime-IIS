// Creates the Turso database "primeiis-test" if it is missing, and a token that lasts one hour.
// Runs only in GitHub Actions. The logs are public, so it prints no names, addresses or tokens.
import { appendFileSync } from 'node:fs';

const NAME = 'primeiis-test';
const { TURSO_API_TOKEN, GITHUB_ENV } = process.env;
if (!TURSO_API_TOKEN || !GITHUB_ENV) throw new Error('This script runs only in GitHub Actions');

const hide = (value) => console.log(`::add-mask::${value}`);

async function turso(method, path, body) {
  const response = await fetch(`https://api.turso.tech/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${TURSO_API_TOKEN}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 404 && method === 'GET') return null;
  if (!response.ok) {
    const step = path.replace(/organizations\/[^/]+/, 'organizations/…');
    const hint = response.status === 401 ? ' The API token is not valid.' : '';
    throw new Error(`Turso answered ${response.status} to ${method} ${step}.${hint}`);
  }
  return response.json();
}

const list = await turso('GET', '/organizations');
const organizations = Array.isArray(list) ? list : (list?.organizations ?? []);
const owner = organizations.find((item) => item.type === 'personal') ?? organizations[0];
if (!owner) throw new Error('This Turso account has no organization');
hide(owner.slug);
const root = `/organizations/${owner.slug}`;

let database = await turso('GET', `${root}/databases/${NAME}`);
if (database) {
  console.log('The test database exists');
} else {
  const groups = (await turso('GET', `${root}/groups`))?.groups ?? [];
  let group = (groups.find((item) => item.name === 'default') ?? groups[0])?.name;
  if (!group) {
    group = 'default';
    await turso('POST', `${root}/groups`, { name: group, location: 'aws-eu-west-1' });
    console.log('Created a group in Europe');
  }
  await turso('POST', `${root}/databases`, { name: NAME, group });
  database = await turso('GET', `${root}/databases/${NAME}`);
  console.log('Created the test database');
}

const host = database?.database?.Hostname ?? database?.database?.hostname;
if (!host) throw new Error('Turso did not give the address of the database');
hide(host);
const { jwt } = await turso(
  'POST',
  `${root}/databases/${NAME}/auth/tokens?expiration=1h&authorization=full-access`,
);
hide(jwt);
appendFileSync(GITHUB_ENV, `TURSO_TEST_URL=libsql://${host}\nTURSO_TEST_TOKEN=${jwt}\n`);
console.log('The test database is ready');
