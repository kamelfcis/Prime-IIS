import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { createdAt, deletedAt, flag, id, isFlag, updatedAt } from './columns';
import { mediaRef } from './media';

export const employees = sqliteTable(
  'employees',
  {
    id: id(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull().default(''),
    titleEn: text('title_en').notNull(),
    titleAr: text('title_ar').notNull().default(''),
    phone: text('phone'),
    whatsapp: text('whatsapp'),
    email: text('email'),
    photoMediaId: mediaRef('photo_media_id'),
    isActive: flag('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [isFlag('ck_employees_active', t.isActive)],
);

export const businessCards = sqliteTable(
  'business_cards',
  {
    id: id(),
    employeeId: text('employee_id')
      .notNull()
      .unique()
      .references(() => employees.id, { onDelete: 'cascade' }),
    /** Printed in the QR code, so two people never share one. */
    slug: text('slug').notNull().unique(),
    isPublic: flag('is_public').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [isFlag('ck_cards_public', t.isPublic)],
);
