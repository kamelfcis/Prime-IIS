import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { adminUsers, connect, runMigrations, seedBase, type Connection } from '@prime/database';
import { CLIENT_HEADER, FILE_NAME_HEADER, ITEM_KINDS } from '@prime/shared';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createStore } from '../src/storage';

// Whatever someone sends, the server answers with a clear refusal and never falls over.
const OWNER = { email: 'owner@example.com', password: 'violet kettle orbit' };
const TEXTS = [
  '',
  "' OR 1=1; --",
  '%00\0',
  '\ud800',
  '../../../etc/passwd',
  '<script>alert(1)</script>{{text:0}}$&',
  '٩'.repeat(300),
  'a'.repeat(60_000),
];
const VALUES: unknown[] = [...TEXTS, null, true, -1, 1e308, 0.1, [], {}, [[]], ['x', null]];
const IDS = ['missing', '%00', '%ff', '..%2f..%2fx', "'%20OR%201=1", 'a'.repeat(5000), '__proto__'];

let folder = '';
let connection: Connection;
let app: ReturnType<typeof createApp>;
let routes: ReturnType<typeof createModules>['routes'];
let agent: ReturnType<typeof request.agent>;

beforeAll(async () => {
  folder = mkdtempSync(path.join(tmpdir(), 'prime-hostile-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'h.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  await connection.db.insert(adminUsers).values({
    id: 'owner',
    email: OWNER.email,
    name: 'Owner',
    roleId: 'role-owner',
    passwordHash: await hashPassword(OWNER.password),
  });
  const logger = createLogger('silent');
  const modules = createModules({
    db: connection.db,
    store: createStore({ kind: 'local', folder: path.join(folder, 'f'), baseUrl: 'http://x.test' }),
    printer: { print: async () => Buffer.from('%PDF-1.7'), close: async () => {} },
    logger,
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  routes = modules.routes;
  app = createApp({ config: { webOrigins: [] }, logger, ...modules });
  agent = request.agent(app).set(CLIENT_HEADER, 'test');
  await agent.post('/v1/auth/login').send(OWNER).expect(204);
});
afterAll(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

/** Every value of an object replaced by something strange, one at a time. */
function* spoil(value: unknown): Generator<unknown> {
  yield* VALUES;
  if (typeof value !== 'object' || value === null) return;
  for (const [key, inner] of Object.entries(value)) {
    for (const bad of spoil(inner)) {
      if (Array.isArray(value))
        yield value.map((old, index) => (String(index) === key ? bad : old));
      else yield { ...value, [key]: bad };
    }
  }
}
const isFault = (status: number) => status >= 500 && status !== 503;

describe('strange requests', () => {
  it('get a refusal on every address', async () => {
    const faults: string[] = [];
    for (const { method, path: to } of routes) {
      if (to === '/auth/logout') continue;
      for (const id of to.includes(':') ? IDS : ['']) {
        for (const body of method === 'get' ? [undefined] : [{}, [], 'x', null, { id: null }]) {
          const call = agent[method](`/v1${to.replace(/:\w+/, id)}`);
          const { status } = await (body === undefined
            ? call.query({ page: '-1', q: '%_\\\0', before: 'x', status: 'x', id: '\0' })
            : call.set('Content-Type', 'application/json').send(JSON.stringify(body)));
          if (isFault(status)) faults.push(`${method} ${to} ${id.slice(0, 20)} ${status}`);
        }
      }
    }
    expect(faults).toEqual([]);
  }, 120_000);

  it('cannot break a form, whichever field is spoiled', async () => {
    const get = async (address: string) => (await agent.get(`/v1${address}`).expect(200)).body;
    const make = async (address: string, body: object) =>
      (await agent.post(`/v1${address}`).send(body).expect(201)).body;
    const quotation = await make('/quotations', {});
    const profile = await make('/profiles', { language: 'en' });
    const employee = await make('/employees', {
      nameAr: 'ا',
      nameEn: 'Ab',
      titleAr: '',
      titleEn: '',
      phone: null,
      whatsapp: null,
      email: null,
      mediaId: null,
      isPublic: false,
    });
    const forms: [method: 'post' | 'put', address: string, body: object][] = [
      [
        'put',
        `/quotations/${quotation.id}`,
        {
          ...quotation.values,
          items: [{ description: 'x', partNumber: '', quantity: '1', unitPrice: '1' }],
          seenAt: quotation.updatedAt,
        },
      ],
      [
        'put',
        `/profiles/${profile.id}`,
        {
          content: {
            order: profile.content.order,
            hidden: ['03'],
            texts: { '03.0': 'x' },
            pictures: {},
          },
          seenAt: profile.updatedAt,
        },
      ],
      ['put', `/employees/${employee.id}`, { ...employee.values, seenAt: employee.updatedAt }],
      ['post', `/employees/${employee.id}/preview`, employee.values],
      ['post', '/users', { email: 'x@example.com', name: 'X', role: 'sales' }],
      ['post', '/auth/password', { currentPassword: 'x', newPassword: 'x' }],
    ];
    for (const address of ['/settings/company', '/settings/seo']) {
      const { values, updatedAt } = await get(address);
      forms.push(['put', address, { ...values, seenAt: updatedAt }]);
    }
    for (const kind of ITEM_KINDS) {
      const [first] = (await get(`/content/${kind}`)).items;
      if (!first) continue;
      forms.push([
        'put',
        `/content/${kind}/${first.id}`,
        { ...first.values, seenAt: first.updatedAt },
      ]);
    }
    expect(forms.length).toBeGreaterThan(10);
    const faults: string[] = [];
    const stale: string[] = [];
    let count = 0;
    for (const [method, address, body] of forms) {
      const { seenAt: first } = body as { seenAt?: string };
      let seenAt = first;
      for (const spoiled of spoil(body)) {
        count += 1;
        // Some strange values are allowed and saved. The next try needs the new version
        const isCurrent = !!first && (spoiled as { seenAt?: unknown } | null)?.seenAt === first;
        const bad = isCurrent ? { ...(spoiled as object), seenAt } : spoiled;
        const { status, body: answer } = await agent[method](`/v1${address}`)
          .set('Content-Type', 'application/json')
          .send(JSON.stringify(bad));
        if (isCurrent && status === 200) seenAt = answer.updatedAt;
        if (isCurrent && status === 409) stale.push(address);
        if (isFault(status))
          faults.push(`${method} ${address} ${JSON.stringify(bad).slice(0, 200)}`);
      }
    }
    expect(faults).toEqual([]);
    expect(stale).toEqual([]);
    expect(count).toBeGreaterThan(1000);
  }, 180_000);

  it('cannot smuggle a file, a header or a huge body', async () => {
    const upload = (name: string, bytes: Buffer) =>
      agent
        .post('/v1/media?folder=services')
        .set('Content-Type', 'image/png')
        .set(FILE_NAME_HEADER, name)
        .send(bytes);
    expect((await upload('x.png', Buffer.from('no picture'))).status).toBe(422);
    const names = ['%', '..%2f..%2fx.png', '%00.png', `${'x'.repeat(3000)}.png`];
    for (const [index, name] of names.entries()) {
      // Each one is different, because the library stores the same picture only once
      const picture = await sharp({
        create: { width: 8 + index, height: 8, channels: 3, background: '#10243a' },
      })
        .png()
        .toBuffer();
      const { status, body } = await upload(name, picture);
      expect(status, name).toBe(201);

      expect(body.item.filename, name).toMatch(/^[^/\\\p{Cc}]{1,200}$/u);
    }
    const post = (body: string, type = 'application/json') =>
      request(app)
        .post('/v1/inquiries')
        .set(CLIENT_HEADER, 'test')
        .set('Content-Type', type)
        .send(body);
    expect((await post('{"a":')).status).toBe(400);
    expect((await post(`{"message":"${'x'.repeat(200_000)}"}`)).status).toBe(413);
    expect((await post('['.repeat(50_000) + ']'.repeat(50_000))).status).toBeLessThan(500);
    expect((await post('{"__proto__":{"isAdmin":true}}')).status).toBe(422);
    expect(({} as { isAdmin?: boolean }).isAdmin).toBeUndefined();
    expect((await post('<x/>', 'text/xml')).status).toBeLessThan(500);
  });
});
