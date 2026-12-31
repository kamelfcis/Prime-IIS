import { Button, Field, Input, Select, Tabs } from '@prime/design-system';
import {
  LANGUAGES,
  SERVICE_AVAILABILITIES,
  type ItemInput,
  type Language,
  type PublicFolder,
  type StoredItem,
} from '@prime/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useText } from '../../lib/i18n';
import { PageHeader } from '../PageHeader';
import { useSession } from '../session';
import { Columns, LinesControl, PairField, PictureField } from './fields';
import { ItemsEditor, type EditorOptions } from './ItemsEditor';
import { PublishBar } from './PublishBar';
import { CONTENT_TEXT } from './texts';
import type { Form } from './use-form';
import { useAllItems } from './use-items';

type Described = { nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string };
const NO_NAME = { nameAr: '', nameEn: '', descriptionAr: '', descriptionEn: '' };

/** "name" and "Ar" become "nameAr". */
const inLanguage = (name: string, language: Language) =>
  `${name}${language === 'ar' ? 'Ar' : 'En'}`;

function useDescribe() {
  const { language } = useSession();
  return ({ values }: { values: Described }) => ({
    title: language === 'ar' ? values.nameAr : values.nameEn,
    detail: language === 'ar' ? values.descriptionAr : values.descriptionEn,
  });
}

/** Name and description, which services, categories and products have in common. */
function Names<Values extends Described>({ form }: { form: Form<Values> }) {
  const { fields } = useText(CONTENT_TEXT);
  const { values, errors } = form;
  const set = (name: 'name' | 'description') => (pair: Record<Language, string>) => {
    for (const language of LANGUAGES) {
      const field = inLanguage(name, language) as keyof Described;
      form.set(field, pair[language] as Values[keyof Described]);
    }
  };
  return (
    <>
      <PairField
        required
        label={fields.name ?? ''}
        value={{ ar: values.nameAr, en: values.nameEn }}
        onChange={set('name')}
        errors={errors}
        path={(language) => inLanguage('name', language)}
      />
      <PairField
        rows={3}
        label={fields.description ?? ''}
        value={{ ar: values.descriptionAr, en: values.descriptionEn }}
        onChange={set('description')}
        errors={errors}
        path={(language) => inLanguage('description', language)}
      />
    </>
  );
}
function ItemPicture<Values extends { mediaId: string | null }>({
  form,
  item,
  folder,
  label,
}: {
  form: Form<Values>;
  item: { picture: StoredItem<'services'>['picture'] } | null;
  folder: PublicFolder;
  label?: string | undefined;
}) {
  const text = useText(CONTENT_TEXT);
  return (
    <PictureField
      label={label ?? text.picture}
      stored={item?.picture ?? null}
      value={form.values.mediaId}
      onChange={(mediaId) => form.set('mediaId', mediaId)}
      folder={folder}
      error={form.errors.mediaId}
    />
  );
}

export function ServicesScreen() {
  const text = useText(CONTENT_TEXT);
  const describe = useDescribe();
  const options: EditorOptions<'services'> = {
    kind: 'services',
    blank: { ...NO_NAME, availability: 'core', mediaId: null },
    describe,
    fields: (form, item) => (
      <>
        <Names form={form} />
        <Field label={text.fields.availability ?? ''}>
          {(control) => (
            <Select
              {...control}
              value={form.values.availability}
              onValueChange={(value) =>
                form.set(
                  'availability',
                  SERVICE_AVAILABILITIES.find((known) => known === value) ?? 'core',
                )
              }
              options={SERVICE_AVAILABILITIES.map((value) => ({
                value,
                label: text.availability[value],
              }))}
            />
          )}
        </Field>
        <ItemPicture form={form} item={item} folder="services" />
      </>
    ),
  };
  return <ItemsEditor options={options} />;
}

function Categories() {
  const text = useText(CONTENT_TEXT);
  const describe = useDescribe();
  const options: EditorOptions<'categories'> = {
    kind: 'categories',
    blank: { ...NO_NAME, quoteNeedsAr: [], quoteNeedsEn: [], mediaId: null },
    describe,
    hasPictures: true,
    fields: (form, item) => (
      <>
        <Names form={form} />
        <Columns>
          {LANGUAGES.map((language) => {
            const field = inLanguage('quoteNeeds', language) as 'quoteNeedsAr' | 'quoteNeedsEn';
            const problem = Object.entries(form.errors).find(([path]) => path.startsWith(field));
            return (
              <Field
                key={language}
                label={text.inLanguage(text.fields.quoteNeeds ?? '', text[language])}
                hint={text.oneEach}
                error={problem?.[1]}
              >
                {(control) => (
                  <LinesControl
                    control={control}
                    language={language}
                    value={form.values[field]}
                    onChange={(lines) => form.set(field, lines)}
                  />
                )}
              </Field>
            );
          })}
        </Columns>
        <ItemPicture form={form} item={item} folder="products" />
      </>
    ),
  };
  return <ItemsEditor withHeader={false} options={options} />;
}

function Specifications({ form }: { form: Form<ItemInput<'products'>> }) {
  const text = useText(CONTENT_TEXT);
  const { specifications } = form.values;
  const names = ['nameAr', 'nameEn', 'value'] as const;
  const change = (at: number, name: (typeof names)[number], value: string) =>
    form.set(
      'specifications',
      specifications.map((row, index) => (index === at ? { ...row, [name]: value } : row)),
    );
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-3 text-small font-medium">{text.fields.specifications}</legend>
      {specifications.map((row, index) => (
        // Rows have no name of their own, and new ones only join at the end
        <div key={index} className="grid items-start gap-3 border-t pt-4 sm:grid-cols-2">
          {names.map((name) => (
            <Field
              key={name}
              label={text.spec[name]}
              error={form.errors[`specifications.${index}.${name}`]}
            >
              {(control) => (
                <Input
                  {...control}
                  dir={name === 'nameEn' ? 'ltr' : name === 'nameAr' ? 'rtl' : 'auto'}
                  className="rtl:text-start"
                  value={row[name]}
                  onChange={(event) => change(index, name, event.target.value)}
                />
              )}
            </Field>
          ))}
          <Button
            variant="destructive-ghost"
            className="self-end justify-self-start"
            onClick={() =>
              form.set(
                'specifications',
                specifications.filter((_, at) => at !== index),
              )
            }
          >
            <Trash2 aria-hidden />
            {text.spec.remove(index + 1)}
          </Button>
        </div>
      ))}
      <Button
        className="self-start"
        onClick={() =>
          form.set('specifications', [...specifications, { nameAr: '', nameEn: '', value: '' }])
        }
      >
        <Plus aria-hidden />
        {text.spec.add}
      </Button>
    </fieldset>
  );
}

function Products() {
  const text = useText(CONTENT_TEXT);
  const { language } = useSession();
  const categories = useAllItems('categories');
  const brands = useAllItems('brands');
  const categoryOptions = (categories.data ?? []).map(({ id, values }) => ({
    value: id,
    label: language === 'ar' ? values.nameAr : values.nameEn,
  }));
  const categoryName = (id: string) => categoryOptions.find(({ value }) => value === id)?.label;
  // A select cannot hold an empty value
  const NONE = 'none';
  const options: EditorOptions<'products'> = {
    kind: 'products',
    blank: {
      ...NO_NAME,
      categoryId: '',
      brandId: null,
      partNumber: null,
      specifications: [],
      mediaId: null,
    },
    describe: ({ values }) => ({
      title: language === 'ar' ? values.nameAr : values.nameEn,
      detail: [values.partNumber, categoryName(values.categoryId)].filter(Boolean).join(' · '),
    }),
    hasPictures: true,
    fields: (form, item) => (
      <>
        <Names form={form} />
        <Columns>
          <Field required label={text.fields.categoryId ?? ''} error={form.errors.categoryId}>
            {(control) => (
              <Select
                {...control}
                value={form.values.categoryId}
                onValueChange={(value) => form.set('categoryId', value)}
                options={categoryOptions}
              />
            )}
          </Field>
          <Field label={text.fields.brandId ?? ''} error={form.errors.brandId}>
            {(control) => (
              <Select
                {...control}
                value={form.values.brandId ?? NONE}
                onValueChange={(value) => form.set('brandId', value === NONE ? null : value)}
                options={[
                  { value: NONE, label: text.none },
                  ...(brands.data ?? []).map(({ id, values }) => ({
                    value: id,
                    label: values.name,
                  })),
                ]}
              />
            )}
          </Field>
          <Field label={text.fields.partNumber ?? ''} error={form.errors.partNumber}>
            {(control) => (
              <Input
                {...control}
                dir="ltr"
                value={form.values.partNumber ?? ''}
                onChange={(event) => form.set('partNumber', event.target.value || null)}
              />
            )}
          </Field>
        </Columns>
        <Specifications form={form} />
        <ItemPicture form={form} item={item} folder="products" />
      </>
    ),
  };
  return <ItemsEditor withHeader={false} options={options} />;
}

/** The approved screen shows the categories. Single products are a second tab. */
export function ProductsScreen() {
  const text = useText(CONTENT_TEXT);
  const [params, setParams] = useSearchParams();
  const { categories, products } = text.kinds;
  const tab = params.get('tab') === 'products' ? 'products' : 'categories';
  return (
    <>
      <PageHeader title={text.sections['home-products']} />
      <PublishBar />
      <Tabs
        label={text.sections['home-products']}
        value={tab}
        onValueChange={(value) => setParams({ tab: value })}
        tabs={[
          {
            value: 'categories',
            label: categories.title,
            content: (
              <Panel>
                <Categories />
              </Panel>
            ),
          },
          {
            value: 'products',
            label: products.title,
            content: (
              <Panel>
                <Products />
              </Panel>
            ),
          },
        ]}
      />
    </>
  );
}
const Panel = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-col gap-5">{children}</div>
);

export function BrandsScreen() {
  const text = useText(CONTENT_TEXT);
  const { language } = useSession();
  const options: EditorOptions<'brands'> = {
    kind: 'brands',
    blank: {
      name: '',
      scopeAr: '',
      scopeEn: '',
      mediaId: null,
      logoPermissionRef: '',
      logoShown: true,
    },
    describe: ({ values }) => ({
      title: values.name,
      detail: language === 'ar' ? values.scopeAr : values.scopeEn,
    }),
    fields: (form, item) => (
      <>
        <Field required label={text.fields.name ?? ''} error={form.errors.name}>
          {(control) => (
            <Input
              {...control}
              dir="ltr"
              value={form.values.name}
              onChange={(event) => form.set('name', event.target.value)}
            />
          )}
        </Field>
        <PairField
          label={text.fields.scope ?? ''}
          value={{ ar: form.values.scopeAr, en: form.values.scopeEn }}
          onChange={({ ar, en }) => {
            form.set('scopeAr', ar);
            form.set('scopeEn', en);
          }}
          errors={form.errors}
          path={(of) => inLanguage('scope', of)}
        />
        <ItemPicture form={form} item={item} folder="brands" label={text.fields.logo} />
        {form.values.mediaId && (
          <Field label={text.fields.logoShown ?? ''}>
            {(control) => (
              <Select
                {...control}
                value={form.values.logoShown ? 'logo' : 'name'}
                onValueChange={(value) => form.set('logoShown', value === 'logo')}
                options={[
                  { value: 'logo', label: text.brandShows.logo },
                  { value: 'name', label: text.brandShows.name },
                ]}
              />
            )}
          </Field>
        )}
        {(form.values.mediaId || form.values.logoPermissionRef) && (
          <Field
            required
            label={text.fields.logoPermissionRef ?? ''}
            error={form.errors.logoPermissionRef}
          >
            {(control) => (
              <Input
                {...control}
                value={form.values.logoPermissionRef}
                onChange={(event) => form.set('logoPermissionRef', event.target.value)}
              />
            )}
          </Field>
        )}
      </>
    ),
  };
  return <ItemsEditor options={options} />;
}

export function SocialLinks() {
  const text = useText(CONTENT_TEXT);
  const options: EditorOptions<'social'> = {
    kind: 'social',
    blank: { label: '', url: '' },
    describe: ({ values }) => ({ title: values.label, detail: values.url }),
    fields: (form) => (
      <>
        <Field required label={text.fields.label ?? ''} error={form.errors.label}>
          {(control) => (
            <Input
              {...control}
              value={form.values.label}
              onChange={(event) => form.set('label', event.target.value)}
            />
          )}
        </Field>
        <Field required label={text.fields.url ?? ''} error={form.errors.url}>
          {(control) => (
            <Input
              {...control}
              type="url"
              value={form.values.url}
              onChange={(event) => form.set('url', event.target.value)}
            />
          )}
        </Field>
      </>
    ),
  };
  return <ItemsEditor withHeader={false} options={options} />;
}
