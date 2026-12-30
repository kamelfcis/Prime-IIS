import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  companySettings,
  connect,
  runMigrations,
  seedBase,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  digitalCardSchema,
  employeeSchema,
  employeesSchema,
  type RoleKey,
} from '@prime/shared';
import jsQR from 'jsqr';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
let folder = '';
let connection: Connection;
let app: ReturnType<typeof createApp>;
let printed: string[];

beforeEach(async () => {
  printed = [];
  folder = mkdtempSync(path.join(tmpdir(), 'prime-cards-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'c.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  const logger = createLogger('silent');
  app = createApp({
    config: { webOrigins: [] },
    logger,
    ...createModules({
      db: connection.db,
      store: createStore({
        kind: 'local',
        folder: path.join(folder, 'files'),
        baseUrl: 'http://files.test',
      }),
      printer: {
        print: async (html) => {
          printed.push(html);
          return Buffer.from('%PDF-1.7');
        },
        close: async () => {},
      },
      logger,
      hashSecret: 'x'.repeat(32),
      secureCookie: false,
    }),
  });
});
afterEach(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});
async function signIn(role: RoleKey = 'owner') {
  const email = `${role}@example.com`;
  await connection.db.insert(adminUsers).values({
    id: `user-${role}`,
    email,
    name: `Test ${role}`,
    roleId: `role-${role}`,
    passwordHash: await hashPassword(PASSWORD),
  });
  const agent = request.agent(app).set(CLIENT_HEADER, 'web');
  await agent.post('/v1/auth/login').send({ email, password: PASSWORD }).expect(204);
  return agent;
}
const PERSON = {
  nameAr: 'اسم تجريبي',
  nameEn: 'Sample Person',
  titleAr: 'مدير',
  titleEn: 'Manager',
  phone: '+20 100 000 0000',
  whatsapp: null,
  email: 'sample@example.com',
  mediaId: null,
  isPublic: true,
};
const parse = (response: { body: unknown }) => employeeSchema.parse(response.body);
/** Reads the code from the picture, like a phone. */
async function scan(html: string): Promise<string | undefined> {
  const [svg = ''] = /<svg[^>]*crispEdges[\s\S]*?<\/svg>/.exec(html) ?? [];
  // As small as on paper: 20 mm at the resolution of an ordinary camera
  const { data, info } = await sharp(Buffer.from(svg), { density: 300 })
    .resize(240)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
}

it('makes a card whose QR code opens the page of that person', async () => {
  const agent = await signIn();
  const added = parse(await agent.post('/v1/employees').send(PERSON).expect(201));
  expect(added).toMatchObject({
    slug: 'sample-person',
    qrTarget: 'https://www.primeiis.com/card/sample-person',
    values: { phone: '+201000000000' },
  });
  const { body } = await agent
    .post(`/v1/employees/${added.id}/preview`)
    .send({ ...PERSON, nameEn: 'Typed <b>' })
    .expect(200);
  expect(await scan(body.html)).toBe(added.qrTarget);
  expect(body.html).toContain('Typed &lt;b&gt;');
  expect(body.html).toContain('@page{size:96mm 61mm');
  // No line for what the company has not given yet
  expect(body.html).not.toContain('Address');
  expect(body.html).toContain('@primeiis');

  const file = await agent.post(`/v1/employees/${added.id}/pdf`).expect(200);
  expect(file.headers['content-type']).toContain('application/pdf');
  expect(printed[0]).toContain('Sample Person');

  // Anyone with the printed card can open it, and sees nothing else
  const card = digitalCardSchema
    .strict()
    .parse((await request(app).get('/v1/cards/sample-person').expect(200)).body);
  expect(card).toMatchObject({ name: { en: 'Sample Person' }, phone: '+201000000000' });
});

it('can point every code to the link page of the company', async () => {
  await connection.db.update(companySettings).set({ cardQrMode: 'linktree' });
  const agent = await signIn();
  const { id, qrTarget } = parse(await agent.post('/v1/employees').send(PERSON).expect(201));
  expect(qrTarget).toContain('linktr.ee');
  const { body } = await agent.post(`/v1/employees/${id}/preview`).send(PERSON).expect(200);
  expect(await scan(body.html)).toBe(qrTarget);
});

it('closes a card that is off or deleted, and never gives its address to someone else', async () => {
  const agent = await signIn();
  const first = parse(await agent.post('/v1/employees').send(PERSON).expect(201));
  const at = `/v1/employees/${first.id}`;
  const renamed = { ...PERSON, nameEn: 'Other Name', seenAt: first.updatedAt };
  const changed = parse(await agent.put(at).send(renamed).expect(200));
  // The address is already on paper
  expect(changed.slug).toBe('sample-person');
  await agent.put(at).send(renamed).expect(409);

  const off = { ...PERSON, isPublic: false, seenAt: changed.updatedAt };
  await agent.put(at).send(off).expect(200);
  await request(app).get('/v1/cards/sample-person').expect(404);

  await agent.delete(at).expect(204);
  const second = parse(await agent.post('/v1/employees').send(PERSON).expect(201));
  expect(second.slug).toBe('sample-person-2');
  await request(app).get('/v1/cards/sample-person').expect(404);
  expect(employeesSchema.parse((await agent.get('/v1/employees')).body).employees).toHaveLength(1);
});

it('is only for those who may manage employees', async () => {
  await request(app).get('/v1/employees').expect(401);
  const sales = await signIn('sales');
  await sales.get('/v1/employees').expect(403);
  await sales.post('/v1/employees').send(PERSON).expect(403);
  const owner = await signIn('owner');
  const wrong = await owner
    .post('/v1/employees')
    .send({ ...PERSON, nameAr: '', phone: '0100', mediaId: 'gone' })
    .expect(422);
  expect(wrong.body.error.fields).toEqual({ nameAr: 'required', phone: 'invalid_phone' });
});
