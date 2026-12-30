import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  auditLogs,
  companySettings,
  connect,
  inquiries,
  mediaAssets,
  quotations,
  runMigrations,
  seedBase,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  inquiryPageSchema,
  inquirySchema,
  quotationPageSchema,
  quotationSchema,
  type Quotation,
  type RoleKey,
} from '@prime/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createPrinter, type Printer } from '../src/print/printer';
import { createStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
let folder = '';
let connection: Connection;
let printed: string[];

beforeEach(async () => {
  printed = [];
  folder = mkdtempSync(path.join(tmpdir(), 'prime-quotes-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'q.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
});
afterEach(() => {
  vi.useRealTimers();
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

const fakePrinter: Printer = {
  print: async (html) => {
    printed.push(html);
    return Buffer.from(`%PDF-1.7 ${printed.length} ${Math.random()}`);
  },
  close: async () => {},
};
function createTestApp(printer: Printer | null = fakePrinter) {
  const logger = createLogger('silent');
  const store = createStore({
    kind: 'local',
    folder: path.join(folder, 'files'),
    baseUrl: 'http://files.test',
  });
  const modules = createModules({
    db: connection.db,
    store,
    printer,
    logger,
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  return createApp({
    config: { webOrigins: [] },
    logger,
    ...modules,
    ...(store.router ? { files: store.router } : {}),
  });
}
async function signIn(role: RoleKey = 'sales', app = createTestApp()) {
  const email = `${role}@example.com`;
  await connection.db
    .insert(adminUsers)
    .values({
      id: `user-${role}`,
      email,
      name: `Test ${role}`,
      roleId: `role-${role}`,
      passwordHash: await hashPassword(PASSWORD),
    })
    .onConflictDoNothing();
  const agent = request.agent(app).set(CLIENT_HEADER, 'web');
  await agent.post('/v1/auth/login').send({ email, password: PASSWORD }).expect(204);
  return agent;
}
type Agent = Awaited<ReturnType<typeof signIn>>;
const fieldsOf = (response: { body: { error: { fields?: object } } }) => response.body.error.fields;

const REQUEST = {
  need: 'part',
  message: 'ACS580 7.5 kW',
  company: 'Nile Foods',
  contactName: 'Test Person',
  phone: '٠١٠٠ ٠٠٠ ٠٠٠٠',
  language: 'en',
  template: 'b',
};
const ask = (body: object, app = createTestApp()) =>
  request(app).post('/v1/inquiries').set(CLIENT_HEADER, 'web').send(body);

describe('requests from the website', () => {
  it('arrive with a number, and the dashboard can work on them', async () => {
    const app = createTestApp();
    expect((await ask(REQUEST, app).expect(201)).body.reference).toMatch(/^REQ-\d{4}-001$/);
    expect((await ask(REQUEST, app).expect(201)).body.reference).toMatch(/^REQ-\d{4}-002$/);
    const agent = await signIn('sales', app);
    const page = inquiryPageSchema.parse((await agent.get('/v1/inquiries?q=nile')).body);
    expect(page.total).toBe(2);
    const id = page.inquiries[0]?.id;
    const at = `/v1/inquiries/${id}`;
    const opened = inquirySchema.parse((await agent.get(at).expect(200)).body);
    // An Egyptian number gets its country code, also from Arabic digits
    expect(opened).toMatchObject({ phone: '+201000000000', email: null, status: 'new' });

    await agent.post(`${at}/notes`).send({ body: 'Called, waiting for photo' }).expect(201);
    await agent.patch(`${at}/status`).send({ current: 'new', status: 'in_progress' }).expect(200);
    await agent.patch(`${at}/status`).send({ current: 'new', status: 'closed' }).expect(409);
    const after = inquirySchema.parse((await agent.get(at)).body);
    expect(after.notes[0]).toMatchObject({
      authorName: 'Test sales',
      body: 'Called, waiting for photo',
    });
    expect(after.history).toMatchObject([
      { from: 'new', to: 'in_progress', actorName: 'Test sales' },
    ]);
    expect(inquiryPageSchema.parse((await agent.get('/v1/inquiries?status=new')).body).total).toBe(
      1,
    );
  });

  it('need a message and a way to answer', async () => {
    const wrong = await ask({ ...REQUEST, message: ' ', phone: '', email: 'x' }).expect(422);
    expect(fieldsOf(wrong)).toEqual({ message: 'required', email: 'invalid' });
    const silent = await ask({ ...REQUEST, phone: '', email: '' }).expect(422);
    expect(fieldsOf(silent)).toEqual({ phone: 'contact_needed' });
    await ask({ ...REQUEST, phone: '', email: 'a@example.com' }).expect(201);
  });

  it('are limited, and ignored when a program filled the hidden field', async () => {
    const app = createTestApp();
    await ask({ ...REQUEST, homepage: 'https://spam.example' }, app).expect(201);
    expect(await connection.db.select().from(inquiries)).toEqual([]);
    for (let count = 0; count < 4; count += 1) await ask(REQUEST, app).expect(201);
    const refused = await ask(REQUEST, app).expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
  });
});

const FORM = {
  language: 'ar',
  customerCompany: 'شركة النيل',
  customerContact: null,
  customerPhone: '+201000000000',
  customerEmail: null,
  customerAddress: null,
  currency: 'EGP',
  discount: '10',
  tax: '14',
  validUntil: null,
  leadTime: '3 أسابيع',
  paymentTerms: null,
  conditions: null,
  items: [
    { description: 'مغير سرعة', partNumber: 'ACS580', quantity: '2', unitPrice: '1,500.00' },
    { description: 'تركيب', partNumber: '', quantity: '١', unitPrice: '250.50' },
  ],
};
const parse = (response: { body: unknown }) => quotationSchema.parse(response.body);
const start = async (agent: Agent, body: object = {}) =>
  parse(await agent.post('/v1/quotations').send(body).expect(201));
const save = (agent: Agent, { id, updatedAt }: Quotation, change: object = {}) =>
  agent.put(`/v1/quotations/${id}`).send({ ...FORM, ...change, seenAt: updatedAt });
const issue = (agent: Agent, { id, updatedAt }: Quotation) =>
  agent.post(`/v1/quotations/${id}/issue`).send({ seenAt: updatedAt });
async function issued(agent: Agent, change: object = {}) {
  const draft = parse(await save(agent, await start(agent), change).expect(200));
  return parse(await issue(agent, draft).expect(200));
}

describe('quotations', () => {
  it('start with the defaults, and count exactly', async () => {
    await connection.db.update(companySettings).set({
      quoteTaxBp: 1400,
      quoteValidity: '15 يوم',
      quotePaymentTerms: '50% مقدم',
    });
    const agent = await signIn();
    const draft = await start(agent);
    expect(draft).toMatchObject({ status: 'draft', issueDate: null });
    expect(draft.reference).toMatch(/^PIIS-\d{4}-001$/);
    expect(draft.values).toMatchObject({ tax: '14', paymentTerms: '50% مقدم', items: [] });
    expect(draft.values.validUntil).toMatch(/^\d{4}-\d\d-\d\d$/);

    const saved = parse(await save(agent, draft).expect(200));
    expect(saved.totals).toEqual({
      subtotalMinor: 325050,
      discountMinor: 32505,
      taxMinor: 40956,
      totalMinor: 333501,
    });
    // Totals from outside are ignored, and the numbers come back as they were meant
    expect(saved.values.items[0]).toMatchObject({ quantity: '2', unitPrice: '1500' });
    await save(agent, draft).expect(409);
  });

  it('name the wrong field in the wrong line', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    const answer = await save(agent, draft, {
      customerCompany: '',
      discount: '101',
      items: [FORM.items[0], { description: '', partNumber: '', quantity: '0', unitPrice: '1,5' }],
    }).expect(422);
    expect(fieldsOf(answer)).toEqual({
      customerCompany: 'required',
      discount: 'invalid_number',
      'items.1.description': 'required',
      'items.1.quantity': 'invalid_amount',
      'items.1.unitPrice': 'invalid_amount',
    });
    const huge = { ...FORM.items[0], quantity: '1000000', unitPrice: '10000000000' };
    expect(fieldsOf(await save(agent, draft, { items: [huge] }).expect(422))).toEqual({
      items: 'total_too_large',
    });
  });

  it('are frozen after issuing, whatever changes later', async () => {
    const agent = await signIn();
    const quotation = await issued(agent);
    expect(quotation.issueDate).toMatch(/^\d{4}-/);
    const at = `/v1/quotations/${quotation.id}`;
    const before = (await agent.post(`${at}/preview`).send({}).expect(200)).body.html;
    await connection.db.update(companySettings).set({ phone: '+20299999999', quoteTaxBp: 0 });
    await save(agent, quotation).expect(409);
    await issue(agent, quotation).expect(409);
    await agent.delete(at).expect(409);
    // Even text sent with the preview has no effect
    const after = await agent.post(`${at}/preview`).send({ ...FORM, customerCompany: 'Other' });
    expect(after.body.html).toBe(before);
    expect(before).toContain('3,335.01 EGP');
    // The database refuses it too
    await expect(
      connection.db
        .update(quotations)
        .set({ totalMinor: 1, subtotalMinor: 1, discountMinor: 0, taxMinor: 0 })
        .where(eq(quotations.id, quotation.id)),
    ).rejects.toThrow();
  });

  it('cannot be issued empty or after their end', async () => {
    const agent = await signIn();
    const empty = parse(await save(agent, await start(agent), { items: [] }).expect(200));
    expect(fieldsOf(await issue(agent, empty).expect(422))).toEqual({ items: 'no_items' });
    const old = parse(await save(agent, empty, { validUntil: '2020-01-01' }).expect(200));
    expect(fieldsOf(await issue(agent, old).expect(422))).toEqual({ validUntil: 'date_passed' });
  });

  it('go through their steps in order', async () => {
    const agent = await signIn();
    const { id } = await issued(agent);
    const move = (current: string, status: string) =>
      agent.patch(`/v1/quotations/${id}/status`).send({ current, status, note: 'By phone' });
    await move('issued', 'draft').expect(409);
    await move('issued', 'sent').expect(200);
    await move('issued', 'declined').expect(409);
    const accepted = parse(await move('sent', 'accepted').expect(200));
    expect(accepted.history.map(({ from, to }) => `${from} ${to}`)).toEqual([
      'null draft',
      'draft issued',
      'issued sent',
      'sent accepted',
    ]);
    expect(accepted.history.at(-1)).toMatchObject({ note: 'By phone', actorName: 'Test sales' });
    await move('accepted', 'sent').expect(409);
  });

  it('can be copied into a new draft that remembers its origin', async () => {
    const agent = await signIn();
    const first = await issued(agent, { validUntil: '2999-01-01' });
    const copy = parse(await agent.post(`/v1/quotations/${first.id}/duplicate`).expect(201));
    expect(copy).toMatchObject({
      status: 'draft',
      totals: first.totals,
      revisionOf: { id: first.id, reference: first.reference },
    });
    expect(copy.reference).not.toBe(first.reference);
    // The old end date would be wrong
    expect(copy.values).toEqual({ ...first.values, validUntil: null });
  });

  it('take over the customer of a request and move it along', async () => {
    const app = createTestApp();
    await ask(REQUEST, app).expect(201);
    const agent = await signIn('sales', app);
    const [inquiry] = await connection.db.select().from(inquiries);
    const draft = await start(agent, { inquiryId: inquiry?.id });
    expect(draft.values).toMatchObject({
      language: 'en',
      customerCompany: 'Nile Foods',
      customerContact: 'Test Person',
      customerPhone: '+201000000000',
    });
    const read = async () =>
      inquirySchema.parse((await agent.get(`/v1/inquiries/${inquiry?.id}`)).body);
    expect((await read()).status).toBe('in_progress');
    await issue(agent, parse(await save(agent, draft).expect(200))).expect(200);
    expect(await read()).toMatchObject({
      status: 'quoted',
      quotations: [{ reference: draft.reference, status: 'issued' }],
    });
  });

  it('leave out a phone number that needs a guess', async () => {
    const app = createTestApp();
    await ask({ ...REQUEST, phone: '02 2345 6789' }, app).expect(201);
    const agent = await signIn('sales', app);
    const [inquiry] = await connection.db.select().from(inquiries);
    expect(inquiry?.phone).toBe('0223456789');
    const draft = await start(agent, { inquiryId: inquiry?.id });
    expect(draft.values.customerPhone).toBeNull();
    await agent
      .post(`/v1/quotations/${draft.id}/preview`)
      .send({ ...draft.values, items: FORM.items })
      .expect(200);
  });

  it('delete drafts, and are listed by text and status', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    await issued(agent);
    const list = async (query: string) =>
      quotationPageSchema.parse((await agent.get(`/v1/quotations?${query}`).expect(200)).body);
    expect((await list('')).total).toBe(2);
    expect((await list('status=draft')).quotations[0]?.id).toBe(draft.id);
    expect((await list(`q=${encodeURIComponent('النيل')}`)).total).toBe(1);
    await agent.delete(`/v1/quotations/${draft.id}`).expect(204);
    expect((await list('')).total).toBe(1);
  });

  it('belong to those who may see them', async () => {
    const guest = request(createTestApp()).get('/v1/quotations');
    await guest.expect(401);
    const editor = await signIn('editor');
    await editor.get('/v1/quotations').expect(403);
    await editor.post('/v1/quotations').send({}).expect(403);
    await editor.get('/v1/inquiries').expect(403);
  });
});

describe('the paper', () => {
  it('is printed once, stored privately and opened through a short link', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    await agent.post(`/v1/quotations/${draft.id}/pdf`).expect(409);
    const { id, reference } = await issued(agent);
    const answers = await Promise.all([1, 2].map(() => agent.post(`/v1/quotations/${id}/pdf`)));
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    await agent.post(`/v1/quotations/${id}/pdf`).expect(200);
    const files = await connection.db.select().from(mediaAssets);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({
      visibility: 'private',
      originalFilename: `${reference}.pdf`,
      objectKey: expect.stringMatching(/^quotations\//),
    });
    expect(printed.length).toBeLessThanOrEqual(2);
    const log = await connection.db.select().from(auditLogs);
    expect(log.filter(({ action }) => action === 'document.opened')).toHaveLength(3);
  });

  it('says so when the server cannot print', async () => {
    const agent = await signIn('sales', createTestApp(null));
    const { id } = await issued(agent);
    const answer = await agent.post(`/v1/quotations/${id}/pdf`).expect(503);
    expect(answer.body.error.code).toBe('unavailable');
  });

  it('shows typed text as text', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    const { body } = await agent
      .post(`/v1/quotations/${draft.id}/preview`)
      .send({ ...FORM, customerCompany: '<img src=x onerror=alert(1)>' })
      .expect(200);
    expect(body.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(body.html).not.toContain('<img');
    expect(body.html).toContain('مسودة');
  });

  const browser = process.env.PLAYWRIGHT_CHROMIUM_PATH ?? process.env.CHROMIUM_PATH;
  it.skipIf(!browser)('is a real PDF with several pages', { timeout: 60_000 }, async () => {
    const printer = createPrinter(browser ?? '');
    try {
      const agent = await signIn('sales', createTestApp(printer));
      const items = Array.from({ length: 40 }, () => FORM.items[0]);
      const { id } = await issued(agent, { items });
      const { body } = await agent.post(`/v1/quotations/${id}/pdf`).expect(200);
      const { pathname, search } = new URL(body.url);
      const file = await agent
        .get(pathname + search)
        .buffer(true)
        .parse((answer, done) => {
          const parts: Buffer[] = [];
          answer.on('data', (part: Buffer) => parts.push(part));
          answer.on('end', () => done(null, Buffer.concat(parts)));
        })
        .expect(200);
      const text = (file.body as Buffer).toString('latin1');
      expect(text).toMatch(/^%PDF-/);
      expect(text.match(/\/Type\s*\/Page\b/g)?.length).toBeGreaterThan(2);
      // Letters that can be copied and searched, not pictures of them
      expect(text).toContain('IBMPlexSansArabic');
      expect(text).toContain('/ToUnicode');
    } finally {
      await printer.close();
    }
  });
});
