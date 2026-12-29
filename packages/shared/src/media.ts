import { z } from 'zod';
import type { Permission } from './permissions';

export const UPLOAD_LIMIT_BYTES = 15 * 1024 * 1024;
/** What the browser may offer. The API reads the real type from the content. */
export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
export const FILE_NAME_HEADER = 'X-File-Name';

const PICTURE_WIDTHS = [480, 960, 1600, 2400];
export const LARGEST_WIDTH = 2400;
/** The widths that are stored for a picture. Never larger than the picture itself. */
export const storedWidths = (width: number): number[] =>
  [...PICTURE_WIDTHS.filter((size) => size < width), Math.min(width, LARGEST_WIDTH)].filter(
    (size, index, all) => all.indexOf(size) === index,
  );

export const PUBLIC_FOLDERS = [
  'website',
  'services',
  'products',
  'brands',
  'employees',
  'branding',
] as const;
export type PublicFolder = (typeof PUBLIC_FOLDERS)[number];
/** Private files, and the right that opens them. */
export const PRIVATE_FOLDERS = {
  'company-profiles': 'profiles.edit',
  quotations: 'quotations.manage',
  'business-cards': 'employees.manage',
  documents: 'settings.manage',
} as const satisfies Record<string, Permission>;
export type PrivateFolder = keyof typeof PRIVATE_FOLDERS;

/** One place that uses a picture. The table name tells the dashboard what it is. */
export const mediaUseSchema = z.object({
  table: z.string(),
  id: z.string(),
  nameAr: z.string().nullable(),
  nameEn: z.string().nullable(),
});
export type MediaUse = z.infer<typeof mediaUseSchema>;

export const mediaItemSchema = z.object({
  id: z.string(),
  url: z.string(),
  thumbnailUrl: z.string(),
  /** Smaller versions for small screens. Empty for logos in SVG. */
  sources: z.array(z.object({ width: z.number(), url: z.string() })),
  filename: z.string(),
  folder: z.enum(PUBLIC_FOLDERS),
  mimeType: z.string(),
  sizeBytes: z.number(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  altAr: z.string(),
  altEn: z.string(),
  createdAt: z.iso.datetime(),
});
export type MediaItem = z.infer<typeof mediaItemSchema>;
export const mediaDetailSchema = mediaItemSchema.extend({ uses: z.array(mediaUseSchema) });
export type MediaDetail = z.infer<typeof mediaDetailSchema>;
/** "reused": the same picture was already in the library. */
export const uploadResultSchema = z.object({ item: mediaItemSchema, reused: z.boolean() });
export type UploadResult = z.infer<typeof uploadResultSchema>;

export const mediaQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
  q: z.string().trim().max(100).default(''),
  folder: z.enum(PUBLIC_FOLDERS).optional(),
});
export const mediaPageSchema = z.object({
  items: z.array(mediaItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});
export type MediaPage = z.infer<typeof mediaPageSchema>;

const alt = z.string().trim().max(300, { error: 'too_long' });
export const updateMediaSchema = z.object({ altAr: alt, altEn: alt }).partial();
export const documentLinkSchema = z.object({ url: z.string(), expiresInSeconds: z.number() });
