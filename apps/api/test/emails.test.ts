import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  companySettings,
  connect,
  documentLinks,
  emailMessages,
  inquiries,
  mediaAssets,
  profileRequests,
  profileVersions,
  quotations,
  runMigrations,
  seedBase,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  emailPreviewSchema,
  emailsSchema,
  inquirySchema,
  issuedLinkSchema,
  quotationSchema,
  type RoleKey,
} from '@prime/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createResend, SendError, type Outgoing } from '../src/modules/emails/resend';
import { createStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
let folder = '';
let connection: Connection;
let sent: Outgoing[];
let failures: Error[];

beforeEach(async () => {
  sent = [];
  failures = [];
  folder = mkdtempSync(path.join(tmpdir(), 'prime-emails-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'e.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  await connection.db.update(companySettings).set({ salesEmail: 'team@example.com' });
});
afterEach(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

function start({ isConnected = true, allowed = null as string[] | null } = {}) {
  const logger = createLogger('silent');
  const store = createStore({
    kind: 'local',
    folder: path.join(folder, 'files'),
    baseUrl: 'http://files.test',
  });
  const { mailer, ...modules } = createModules({
    db: connection.db,
    store,
    printer: { print: async () => Buffer.from('%PDF-1.7 the offer'), close: async () => {} },
    email: isConnected
      ? {
          settings: { allowed },
          send: async (email) => {
            const failure = failures.shift();
            if (failure) throw failure;
            sent.push(email);
            return { providerId: `provider-${sent.length}` };
          },
        }
      : null,
    logger,
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  return { app: createApp({ config: { webOrigins: [] }, logger, ...modules }), mailer, store };
}
type Server = ReturnType<typeof start>;
async function signIn({ app }: Server, role: RoleKey = 'sales') {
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
type Agent = Awaited<ReturnType<typeof signIn>>;

const OFFER = {
  language: 'en',
  customerCompany: 'Nile <Foods>',
  customerContact: 'Mona Test',
  customerPhone: null,
  customerEmail: 'mona@example.com',
  customerAddress: null,
  currency: 'EGP',
  discount: '0',
  tax: '14',
  validUntil: null,
  leadTime: '3 weeks',
  paymentTerms: null,
  conditions: null,
  items: [{ description: 'Drive', partNumber: '', quantity: '2', unitPrice: '100' }],
};
async function issue(agent: Agent, change: object = {}) {
  const draft = quotationSchema.parse((await agent.post('/v1/quotations').send({})).body);
  const at = `/v1/quotations/${draft.id}`;
  const saved = await agent
    .put(at)
    .send({ ...OFFER, ...change, seenAt: draft.updatedAt })
    .expect(200);
  await agent.post(`${at}/issue`).send({ seenAt: saved.body.updatedAt }).expect(200);
  return { at, id: draft.id, reference: draft.reference };
}
const emailsOf = async (agent: Agent, type: string, id: string) =>
  emailsSchema.parse((await agent.get(`/v1/emails?type=${type}&id=${id}`).expect(200)).body);
/** The next try happens now instead of later. */
const skipPause = () => connection.db.update(emailMessages).set({ nextAttemptAt: new Date(0) });

describe('a quotation by email', () => {
  it('has the PDF attached, and the customer, number, date and total in the text', async () => {
    const server = start();
    const agent = await signIn(server);
    const { at, id, reference } = await issue(agent);
    const preview = emailPreviewSchema.parse(
      (await agent.post(`${at}/email/preview`).send({}).expect(200)).body,
    );
    expect(preview.attachment).toBe(`${reference}.pdf`);
    expect(preview.message).toContain(reference);
    expect(sent).toEqual([]);

    await agent
      .post(`${at}/email`)
      .send({ key: 'press-0001', to: 'mona@example.com', message: '' })
      .expect(202);
    await server.mailer.settled();
    expect(sent).toHaveLength(1);
    const [email] = sent;
    expect(email).toMatchObject({ to: 'mona@example.com', replyTo: 'team@example.com' });
    expect(email?.attachments).toMatchObject([{ filename: `${reference}.pdf` }]);
    expect(email?.attachments[0]?.content.toString()).toBe('%PDF-1.7 the offer');
    // What the person saw is what the customer gets
    expect(email?.html).toBe(preview.html);
    expect(email?.subject).toContain(reference);
    const year = String(new Date().getUTCFullYear());
    for (const text of ['Dear Mona Test', reference, year, '228.00 EGP', '3 weeks']) {
      expect(email?.html, text).toContain(text);
      expect(email?.text, text).toContain(text);
    }
    expect(email?.html).toContain('Nile &lt;Foods&gt;');
    expect(email?.html).not.toContain('<Foods>');

    const after = quotationSchema.parse((await agent.get(at)).body);
    expect(after.status).toBe('sent');
    expect(after.history.at(-1)).toMatchObject({
      to: 'sent',
      actorName: 'Test sales',
      note: 'mona@example.com',
    });
    expect(await emailsOf(agent, 'quotations', id)).toMatchObject({
      isReady: true,
      emails: [{ template: 'quotation', status: 'sent', attempts: 1 }],
    });
  });

  it('is written in the language of the quotation, with a text of its own', async () => {
    const server = start();
    const agent = await signIn(server);
    const { at } = await issue(agent, { language: 'ar', customerContact: null });
    const message = 'سطر أول\n\nفقرة <b>ثانية</b>';
    await agent
      .post(`${at}/email`)
      .send({ key: 'press-0001', to: 'x@example.com', message })
      .expect(202);
    await server.mailer.settled();
    expect(sent[0]?.html).toContain('dir="rtl"');
    expect(sent[0]?.html).toMatch(/سطر أول\s*<\/p>/);
    expect(sent[0]?.html).toContain('&lt;b&gt;ثانية');
    expect(sent[0]?.html).not.toContain('مرفق مع هذه الرسالة');
  });

  it('leaves once, also when the button is pressed twice', async () => {
    const server = start();
    const agent = await signIn(server);
    const { at } = await issue(agent);
    const body = { key: 'press-0001', to: 'mona@example.com', message: '' };
    await Promise.all([
      agent.post(`${at}/email`).send(body).expect(202),
      agent.post(`${at}/email`).send(body).expect(202),
    ]);
    await server.mailer.settled();
    expect(sent).toHaveLength(1);
    await agent
      .post(`${at}/email`)
      .send({ ...body, key: 'press-0002' })
      .expect(202);
    await server.mailer.settled();
    expect(sent).toHaveLength(2);
  });

  it('needs an issued quotation, a real address and a right to it', async () => {
    const server = start();
    const agent = await signIn(server);
    const draft = quotationSchema.parse((await agent.post('/v1/quotations').send({})).body);
    const body = { key: 'press-0001', to: 'mona@example.com', message: '' };
    await agent.post(`/v1/quotations/${draft.id}/email`).send(body).expect(409);
    await agent.post(`/v1/quotations/${draft.id}/email/preview`).send({}).expect(409);
    const { at, id } = await issue(agent);
    await agent
      .post(`${at}/email`)
      .send({ ...body, to: 'nobody' })
      .expect(422);
    await agent
      .post(`${at}/email`)
      .send({ ...body, to: 'a@example.com\nBcc: b@example.com' })
      .expect(422);
    await agent
      .patch(`${at}/status`)
      .send({ current: 'issued', status: 'cancelled', note: '' })
      .expect(200);
    await agent.post(`${at}/email`).send(body).expect(409);
    const editor = await signIn(server, 'editor');
    await editor.get(`/v1/emails?type=quotations&id=${id}`).expect(403);
    expect(await connection.db.select().from(emailMessages)).toEqual([]);
  });

  it('says so when sending is not set up, and changes nothing', async () => {
    const server = start({ isConnected: false });
    const agent = await signIn(server);
    const { at, id } = await issue(agent);
    await agent.post(`${at}/email/preview`).send({}).expect(200);
    await agent
      .post(`${at}/email`)
      .send({ key: 'press-0001', to: 'mona@example.com', message: '' })
      .expect(503);
    expect((await agent.get(at)).body.status).toBe('issued');
    expect(await emailsOf(agent, 'quotations', id)).toEqual({ isReady: false, emails: [] });
  });
});

describe('the queue', () => {
  const press = async (server: Server) => {
    const agent = await signIn(server);
    const offer = await issue(agent);
    await agent
      .post(`${offer.at}/email`)
      .send({ key: 'press-0001', to: 'mona@example.com', message: '' })
      .expect(202);
    await server.mailer.settled();
    return { agent, ...offer };
  };
  const row = async () => (await connection.db.select().from(emailMessages))[0];

  it('tries again later after a problem that can pass, with the same id', async () => {
    failures = [new SendError('unreachable', true), new SendError('provider_500', true)];
    const server = start();
    const { agent, at } = await press(server);
    expect(await row()).toMatchObject({ status: 'queued', attempts: 1, lastError: 'unreachable' });
    // Not before its time
    server.mailer.kick();
    await server.mailer.settled();
    expect((await row())?.attempts).toBe(1);
    expect((await agent.get(at)).body.status).toBe('issued');
    for (let count = 0; count < 2; count += 1) {
      await skipPause();
      server.mailer.kick();
      await server.mailer.settled();
    }
    expect(await row()).toMatchObject({ status: 'sent', attempts: 3, lastError: null });
    expect(sent[0]?.id).toBe((await row())?.id);
    expect((await agent.get(at)).body.status).toBe('sent');
  });

  it('stops after a final answer, until a person tries again', async () => {
    failures = [new SendError('provider_422', false)];
    const server = start();
    const { agent, id } = await press(server);
    const [failed] = (await emailsOf(agent, 'quotations', id)).emails;
    expect(failed).toMatchObject({ status: 'failed', error: 'provider_422' });
    await agent.post(`/v1/emails/${failed?.id}/retry`).expect(204);
    await server.mailer.settled();
    expect(sent).toHaveLength(1);
    await agent.post(`/v1/emails/${failed?.id}/retry`).expect(409);
    await agent.post('/v1/emails/none/retry').expect(404);
  });

  it('gives up after the last pause', async () => {
    failures = Array.from({ length: 9 }, () => new SendError('unreachable', true));
    const server = start();
    await press(server);
    for (let count = 0; count < 9; count += 1) {
      await skipPause();
      server.mailer.kick();
      await server.mailer.settled();
    }
    expect(await row()).toMatchObject({ status: 'failed', attempts: 6 });
  });

  it('takes over what a stopped server was sending, and two servers never send twice', async () => {
    failures = [new SendError('unreachable', true)];
    const [first, second] = [start(), start()];
    await press(first);
    await connection.db.update(emailMessages).set({ status: 'sending', updatedAt: new Date() });
    first.mailer.kick();
    await first.mailer.settled();
    expect(sent).toHaveLength(0);
    await connection.db
      .update(emailMessages)
      .set({ status: 'sending', updatedAt: new Date(Date.now() - 6 * 60_000) });
    first.mailer.kick();
    second.mailer.kick();
    await Promise.all([first.mailer.settled(), second.mailer.settled()]);
    expect(sent).toHaveLength(1);
  });

  it('finishes a quotation after a server stopped between the email and the status', async () => {
    const server = start();
    const { agent, at } = await press(server);
    await connection.db.update(quotations).set({ status: 'issued' });
    server.mailer.kick();
    await server.mailer.settled();
    expect((await agent.get(at)).body.status).toBe('sent');
    expect(sent).toHaveLength(1);
  });

  it('never writes to strangers outside production', async () => {
    const server = start({ allowed: ['me@example.com'] });
    await press(server);
    expect(sent).toEqual([]);
    expect(await row()).toMatchObject({ status: 'failed', lastError: 'recipient_not_allowed' });
  });
});

describe('requests from the website', () => {
  const ASK = { need: 'part', message: 'Need a drive', email: 'mona@example.com', language: 'en' };
  const ask = ({ app }: Server) =>
    request(app)
      .post('/v1/inquiries')
      .set(CLIENT_HEADER, 'web')
      .send({ company: 'Nile', contactName: 'Mona', phone: '', template: 'a', ...ASK });

  it('tell the team, and an answer goes back to the customer', async () => {
    const server = start();
    const { reference } = (await ask(server).expect(201)).body;
    await server.mailer.settled();
    expect(sent).toMatchObject([{ to: 'team@example.com' }]);
    expect(sent[0]?.subject).toContain(reference);
    expect(sent[0]?.html).toContain('Need a drive');

    const agent = await signIn(server);
    const [row] = await connection.db.select().from(inquiries);
    const at = `/v1/inquiries/${row?.id}`;
    const body = { key: 'press-0001', message: 'We have it.' };
    const preview = await agent.post(`${at}/reply/preview`).send(body).expect(200);
    expect(preview.body.html).toContain('We have it.');
    const after = inquirySchema.parse(
      (await agent.post(`${at}/reply`).send(body).expect(200)).body,
    );
    expect(after).toMatchObject({ status: 'in_progress', notes: [{ body: '✉ We have it.' }] });
    await agent.post(`${at}/reply`).send(body).expect(200);
    await server.mailer.settled();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ to: 'mona@example.com', html: preview.body.html });
  });

  it('are stored even when nobody can be told', async () => {
    const offline = start({ isConnected: false });
    await ask(offline).expect(201);
    await connection.db.update(companySettings).set({ salesEmail: null, email: null });
    await ask(start()).expect(201);
    expect(await connection.db.select().from(inquiries)).toHaveLength(2);
    expect(await connection.db.select().from(emailMessages)).toEqual([]);
  });

  it('cannot be answered by email without an address', async () => {
    const server = start();
    await ask(server).send({ email: '', phone: '01000000000' }).expect(201);
    const agent = await signIn(server);
    const [row] = await connection.db.select().from(inquiries);
    const refused = await agent
      .post(`/v1/inquiries/${row?.id}/reply`)
      .send({ key: 'press-0001', message: 'Hi' })
      .expect(409);
    expect(refused.body.error.fields).toEqual({ id: 'no_email' });
  });
});

describe('the company profile by email', () => {
  /** An approved profile, and one request that waits for a person. */
  async function prepare() {
    const server = start();
    await server.store.put('private', {
      key: 'p.pdf',
      body: Buffer.from('%PDF'),
      contentType: 'application/pdf',
    });
    await connection.db.insert(mediaAssets).values({
      id: 'pdf',
      visibility: 'private',
      objectKey: 'p.pdf',
      originalFilename: 'p.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 4,
      sha256: '0'.repeat(64),
    });
    await connection.db.insert(profileVersions).values({
      id: 'v1',
      language: 'en',
      version: 1,
      status: 'approved',
      isActive: true,
      pdfMediaId: 'pdf',
      content: {},
    });
    await request(server.app)
      .post('/v1/profile-requests')
      .set(CLIENT_HEADER, 'web')
      .send({ email: 'mona@example.com', language: 'en' })
      .expect(201);
    await server.mailer.settled();
    expect(sent).toMatchObject([{ to: 'team@example.com' }]);

    const agent = await signIn(server, 'owner');
    const [row] = await connection.db.select().from(profileRequests);
    return { server, agent, at: `/v1/profile-requests/${row?.id}` };
  }

  it('goes to the customer with a link that survives a second try', async () => {
    const { server, agent, at } = await prepare();
    failures = [new SendError('unreachable', true)];
    const answer = await agent.post(`${at}/approve`).expect(200);
    // The link belongs to the customer, so the dashboard does not show it
    expect(issuedLinkSchema.parse(answer.body).url).toBeNull();
    await server.mailer.settled();
    const [before] = await connection.db.select().from(documentLinks);
    await skipPause();
    server.mailer.kick();
    await server.mailer.settled();
    const stored = await connection.db.select().from(documentLinks);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).toBe(before?.tokenHash);
    const token = /\/document\/([\w-]+)\?lang=en"/.exec(sent[1]?.html ?? '')?.[1];
    expect(token).toMatch(/^[\w-]{32,}$/);
    await request(server.app)
      .post(`/v1/documents/open/${token}`)
      .set(CLIENT_HEADER, 'web')
      .expect(200);
  });

  it('does not leave any more when someone made a newer link', async () => {
    const { server, agent, at } = await prepare();
    failures = [new SendError('unreachable', true)];
    await agent.post(`${at}/approve`).expect(200);
    await server.mailer.settled();
    const { url } = issuedLinkSchema.parse((await agent.post(`${at}/link`).expect(200)).body);
    await skipPause();
    server.mailer.kick();
    await server.mailer.settled();
    expect(sent).toHaveLength(1);
    const { pathname } = new URL(url ?? '');
    await request(server.app)
      .post(pathname.replace('/document', '/v1/documents/open'))
      .set(CLIENT_HEADER, 'web')
      .expect(200);
  });
});

describe('Resend', () => {
  const EMAIL: Outgoing = {
    id: 'message-1',
    to: 'mona@example.com',
    replyTo: 'team@example.com',
    subject: 'Offer',
    html: '<p>Hi</p>',
    text: 'Hi',
    attachments: [{ filename: 'a.pdf', content: Buffer.from('%PDF') }],
  };
  const answer = (status: number, body: object = {}) =>
    vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const settings = { apiKey: 're_test', from: 'PRIME IIS <sales@example.com>', allowed: null };

  it('gets the key, the id and the attachment', async () => {
    const request = answer(200, { id: 'abc' });
    expect(await createResend(settings, request)(EMAIL)).toEqual({ providerId: 'abc' });
    const [url, options] = request.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(options?.headers).toMatchObject({
      Authorization: 'Bearer re_test',
      'Idempotency-Key': 'message-1',
    });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      from: settings.from,
      to: ['mona@example.com'],
      reply_to: 'team@example.com',
      attachments: [{ filename: 'a.pdf', content: 'JVBERg==' }],
    });
  });

  it('answers become codes, and only some problems can pass', async () => {
    const outcome = (request: typeof fetch) =>
      createResend(settings, request)(EMAIL).catch((error: unknown) => error);
    expect(await outcome(answer(422, { message: 'secret detail' }))).toMatchObject({
      code: 'provider_422',
      isTemporary: false,
    });
    expect(await outcome(answer(429))).toMatchObject({ isTemporary: true });
    expect(await outcome(answer(503))).toMatchObject({ isTemporary: true });
    expect(
      await outcome(
        vi.fn<typeof fetch>(async () => {
          throw new Error('no network');
        }),
      ),
    ).toMatchObject({ code: 'unreachable', isTemporary: true });
    expect(await outcome(answer(409, { name: 'invalid_idempotent_request' }))).toEqual({
      providerId: '',
    });
  });
});
