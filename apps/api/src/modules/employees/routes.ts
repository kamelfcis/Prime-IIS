import {
  businessCards,
  companySettings,
  employees,
  socialLinks,
  type Database,
} from '@prime/database';
import {
  cardPath,
  employeeInputSchema,
  saveEmployeeSchema,
  type DigitalCard,
  type Employee,
  type EmployeeInput,
} from '@prime/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { ulid } from 'ulid';
import { HttpError } from '../../http/errors';
import { route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import { changedFields, nextVersion, requireSeen } from '../content/changes';
import { readPictures, requirePictures } from '../content/pictures';
import type { ModuleContext } from '../index';
import { drawCard, type CardData } from './card';

type Reader = Pick<Database, 'select'>;
type Row = { employee: typeof employees.$inferSelect; card: typeof businessCards.$inferSelect };
const exists = isNull(employees.deletedAt);
const DEFAULT_WEBSITE = 'https://www.primeiis.com';

/** "@primeiis" for Instagram, "/in/name" for LinkedIn, as on the approved card. */
const handleOf = (url: string) => {
  const path = new URL(url).pathname.replace(/\/$/, '');
  return /instagram\.com/i.test(url) ? `@${path.slice(1)}` : path || url;
};

export function employeeRoutes({ db, library, printer, originOf }: ModuleContext): Route[] {
  const about = ({ id, nameEn }: { id: string; nameEn: string }) => ({
    summary: nameEn,
    entityType: 'employees',
    entityId: id,
  });
  async function getRow(tx: Reader, id: unknown): Promise<Row> {
    const [row] = await tx
      .select({ employee: employees, card: businessCards })
      .from(employees)
      .innerJoin(businessCards, eq(businessCards.employeeId, employees.id))
      .where(and(eq(employees.id, String(id)), exists));
    if (!row) throw new HttpError('not_found', 'This employee does not exist');
    return row;
  }
  async function readCompany(tx: Reader) {
    const [[company], links] = await Promise.all([
      tx.select().from(companySettings),
      tx
        .select()
        .from(socialLinks)
        .where(eq(socialLinks.isVisible, true))
        .orderBy(asc(socialLinks.position)),
    ]);
    if (!company) throw new Error('The company settings are missing. Run "pnpm db seed"');
    const linkPage = links.find(({ url }) => /\/\/linktr\.ee\//i.test(url))?.url;
    const targetOf = (slug: string) =>
      company.cardQrMode === 'linktree' && linkPage
        ? linkPage
        : `${(company.website ?? DEFAULT_WEBSITE).replace(/\/$/, '')}${cardPath(slug)}`;
    return { company, links, targetOf };
  }
  const toValues = ({ employee, card }: Row): EmployeeInput => ({
    nameAr: employee.nameAr,
    nameEn: employee.nameEn,
    titleAr: employee.titleAr,
    titleEn: employee.titleEn,
    phone: employee.phone,
    whatsapp: employee.whatsapp,
    email: employee.email,
    mediaId: employee.photoMediaId,
    isPublic: card.isPublic,
  });
  async function present(tx: Reader, rows: Row[]): Promise<Employee[]> {
    const { targetOf } = await readCompany(tx);
    const picture = await readPictures(
      tx,
      library,
      rows.map(({ employee }) => employee.photoMediaId),
    );
    return rows.map((row) => ({
      id: row.employee.id,
      slug: row.card.slug,
      qrTarget: targetOf(row.card.slug),
      updatedAt: row.employee.updatedAt.toISOString(),
      photo: picture(row.employee.photoMediaId),
      values: toValues(row),
    }));
  }
  const presentOne = async (tx: Reader, id: unknown) => {
    const [employee] = await present(tx, [await getRow(tx, id)]);
    return employee as Employee;
  };
  async function toCard(slug: string, employee: EmployeeInput): Promise<CardData> {
    const { company, links, targetOf } = await readCompany(db);
    return {
      employee,
      qrTarget: targetOf(slug),
      website: company.website,
      address: { ar: company.addressAr, en: company.addressEn },
      // The link page is what the code is for, so it needs no line of its own
      social: links
        .filter(({ url }) => !/\/\/linktr\.ee\//i.test(url))
        .slice(0, 2)
        .map(({ label, url }) => ({ label, handle: handleOf(url) })),
    };
  }
  /** Printed on paper, so it never changes and never returns to someone else. */
  async function freeSlug(tx: Reader, name: string): Promise<string> {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50) || 'team';
    const taken = new Set((await tx.select().from(businessCards)).map(({ slug }) => slug));
    let slug = base;
    for (let number = 2; taken.has(slug); number += 1) slug = `${base}-${number}`;
    return slug;
  }
  return [
    /** What the QR code opens. Everyone who has the card may read it. */
    route('public', 'get', '/cards/:slug', async ({ req, res }): Promise<DigitalCard> => {
      const [row] = await db
        .select({ employee: employees, card: businessCards })
        .from(businessCards)
        .innerJoin(employees, eq(employees.id, businessCards.employeeId))
        .where(
          and(
            eq(businessCards.slug, String(req.params.slug)),
            eq(businessCards.isPublic, true),
            exists,
          ),
        );
      if (!row) throw new HttpError('not_found', 'This card does not exist');
      const { employee } = row;
      const { company, links } = await readCompany(db);
      const picture = await readPictures(db, library, [employee.photoMediaId]);
      res.setHeader('Cache-Control', 'public, max-age=60');
      return {
        name: { ar: employee.nameAr, en: employee.nameEn },
        title: { ar: employee.titleAr, en: employee.titleEn },
        phone: employee.phone,
        whatsapp: employee.whatsapp,
        email: employee.email,
        photo: picture(employee.photoMediaId)?.url ?? null,
        company: {
          name: company.name,
          website: company.website,
          address: { ar: company.addressAr, en: company.addressEn },
        },
        social: links.map(({ label, url }) => ({ label, url })),
      };
    }),

    route('employees.manage', 'get', '/employees', async () => {
      const rows = await db
        .select({ employee: employees, card: businessCards })
        .from(employees)
        .innerJoin(businessCards, eq(businessCards.employeeId, employees.id))
        .where(exists)
        .orderBy(asc(employees.createdAt), asc(employees.id));
      return { employees: await present(db, rows) };
    }),

    route('employees.manage', 'post', '/employees', async ({ req, res, user }) => {
      const { mediaId, isPublic, ...values } = employeeInputSchema.parse(req.body);
      const id = ulid();
      const employee = await db.transaction(async (tx) => {
        await requirePictures(tx, { mediaId });
        await tx.insert(employees).values({ ...values, id, photoMediaId: mediaId });
        await tx.insert(businessCards).values({
          id: ulid(),
          employeeId: id,
          slug: await freeSlug(tx, values.nameEn),
          isPublic,
        });
        await auditEntry(tx, originOf(req, user.id), {
          action: 'employee.created',
          ...about({ id, nameEn: values.nameEn }),
        });
        return presentOne(tx, id);
      });
      res.status(201);
      return employee;
    }),

    route('employees.manage', 'put', '/employees/:id', async ({ req, user }) => {
      const { seenAt, ...input } = saveEmployeeSchema.parse(req.body);
      const { mediaId, isPublic, ...values } = input;
      return db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        const { id, updatedAt } = row.employee;
        requireSeen(updatedAt, seenAt);
        await requirePictures(tx, { mediaId });
        const fields = changedFields(toValues(row), input);
        if (fields.length) {
          await tx
            .update(employees)
            .set({ ...values, photoMediaId: mediaId, updatedAt: nextVersion(updatedAt) })
            .where(eq(employees.id, id));
          await tx.update(businessCards).set({ isPublic }).where(eq(businessCards.employeeId, id));
          await auditEntry(tx, originOf(req, user.id), {
            action: 'employee.updated',
            ...about({ id, nameEn: values.nameEn }),
            changes: { fields },
          });
        }
        return presentOne(tx, id);
      });
    }),

    route('employees.manage', 'delete', '/employees/:id', async ({ req, user }) => {
      await db.transaction(async (tx) => {
        const { employee } = await getRow(tx, req.params.id);
        // The row stays, so that nobody else ever gets the address on a printed card
        await tx
          .update(employees)
          .set({ deletedAt: new Date(), isActive: false, photoMediaId: null })
          .where(eq(employees.id, employee.id));
        await tx
          .update(businessCards)
          .set({ isPublic: false })
          .where(eq(businessCards.employeeId, employee.id));
        await auditEntry(tx, originOf(req, user.id), {
          action: 'employee.deleted',
          ...about(employee),
        });
      });
    }),

    route('employees.manage', 'post', '/employees/:id/preview', async ({ req }) => {
      const { card } = await getRow(db, req.params.id);
      return { html: drawCard(await toCard(card.slug, employeeInputSchema.parse(req.body))) };
    }),

    route('employees.manage', 'post', '/employees/:id/pdf', async ({ req, res, user }) => {
      if (!printer) throw new HttpError('unavailable', 'This server cannot make PDF files');
      const row = await getRow(db, req.params.id);
      const file = await printer.print(drawCard(await toCard(row.card.slug, toValues(row))));
      await auditEntry(db, originOf(req, user.id), {
        action: 'document.opened',
        ...about(row.employee),
      });
      res.type('application/pdf');
      return file;
    }),
  ];
}
