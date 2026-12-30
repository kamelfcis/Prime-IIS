import { companySettings, seoSettings } from '@prime/database';
import {
  companyInputSchema,
  LANGUAGES,
  seenAtSchema,
  seoInputSchema,
  type Company,
  type CompanyInput,
  type Seo,
} from '@prime/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';
import { changedFields, nextVersion, requireSeen } from './changes';
import type { Reader } from './kinds';
import { readPictures, requirePictures } from './pictures';

const seen = z.object({ seenAt: seenAtSchema });

export function settingsRoutes({ db, library, originOf }: ModuleContext): Route[] {
  async function readCompany(tx: Reader) {
    const [row] = await tx.select().from(companySettings);
    if (!row) throw new Error('The company settings are missing. Run "pnpm db seed"');
    return row;
  }
  async function presentCompany(tx: Reader): Promise<Company> {
    const { quoteTaxBp, updatedAt, ...row } = await readCompany(tx);
    // Named by the schema, so a new secret column could never slip in
    const values = companyInputSchema.parse({ ...row, quoteTaxPercent: quoteTaxBp / 100 });
    const picture = await readPictures(tx, library, [
      values.logoMediaId,
      values.logoReversedMediaId,
    ]);
    return {
      values,
      logo: picture(values.logoMediaId),
      logoReversed: picture(values.logoReversedMediaId),
      updatedAt: updatedAt.toISOString(),
    };
  }
  const toRow = ({ quoteTaxPercent, ...values }: CompanyInput) => ({
    ...values,
    quoteTaxBp: Math.round(quoteTaxPercent * 100),
  });

  async function presentSeo(tx: Reader): Promise<Seo> {
    const rows = await tx.select().from(seoSettings).where(eq(seoSettings.path, '/'));
    const of = (language: string) => {
      const row = rows.find((item) => item.language === language);
      if (!row) throw new Error('The SEO settings are missing. Run "pnpm db seed"');
      return row;
    };
    const [ar, en] = [of('ar'), of('en')];
    const values = seoInputSchema.parse({ ar, en, mediaId: ar.ogMediaId });
    const picture = await readPictures(tx, library, [values.mediaId]);
    return {
      values,
      picture: picture(values.mediaId),
      updatedAt: new Date(Math.max(ar.updatedAt.getTime(), en.updatedAt.getTime())).toISOString(),
    };
  }

  return [
    route('settings.manage', 'get', '/settings/company', () => presentCompany(db)),

    route('settings.manage', 'put', '/settings/company', async ({ req, user }) => {
      const { seenAt } = seen.parse(req.body);
      const next = toRow(companyInputSchema.parse(req.body));
      return db.transaction(async (tx) => {
        const row = await readCompany(tx);
        requireSeen(row.updatedAt, seenAt);
        await requirePictures(tx, {
          logoMediaId: next.logoMediaId,
          logoReversedMediaId: next.logoReversedMediaId,
        });
        const fields = changedFields(row, next);
        if (fields.length) {
          await tx
            .update(companySettings)
            .set({ ...next, updatedAt: nextVersion(row.updatedAt) })
            .where(eq(companySettings.id, 1));
          await auditEntry(tx, originOf(req, user.id), {
            action: 'settings.updated',
            summary: next.name,
            entityType: 'company_settings',
            entityId: '1',
            changes: { fields },
          });
        }
        return presentCompany(tx);
      });
    }),

    route('settings.manage', 'get', '/settings/seo', () => presentSeo(db)),

    route('settings.manage', 'put', '/settings/seo', async ({ req, user }) => {
      const { seenAt } = seen.parse(req.body);
      const next = seoInputSchema.parse(req.body);
      return db.transaction(async (tx) => {
        const before = await presentSeo(tx);
        requireSeen(new Date(before.updatedAt), seenAt);
        await requirePictures(tx, { mediaId: next.mediaId });
        const fields = changedFields(before.values, next);
        if (fields.length) {
          for (const language of LANGUAGES) {
            await tx
              .update(seoSettings)
              .set({
                ...next[language],
                ogMediaId: next.mediaId,
                updatedAt: nextVersion(new Date(before.updatedAt)),
              })
              .where(eq(seoSettings.id, `seo-home-${language}`));
          }
          await auditEntry(tx, originOf(req, user.id), {
            action: 'settings.updated',
            summary: 'SEO',
            entityType: 'seo_settings',
            entityId: '/',
            changes: { fields },
          });
        }
        return presentSeo(tx);
      });
    }),
  ];
}
