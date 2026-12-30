import {
  Button,
  Card,
  CardBody,
  CardHeader,
  cn,
  ErrorState,
  Field,
  LoadingRows,
  Select,
  Switch,
  Tabs,
  toast,
  useMediaQuery,
} from '@prime/design-system';
import {
  CONTENT_SECTIONS,
  contentSectionSchema,
  contentSectionsSchema,
  LANGUAGES,
  TEMPLATE_IDS,
  templateContentSchema,
  type ContentSection,
  type Language,
  type OrderedSection,
  type SectionId,
  type TemplateContent,
  type TemplateId,
  type TextTree,
} from '@prime/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { api, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { ERROR_TEXT } from '../errors';
import { PageHeader } from '../PageHeader';
import { useSession } from '../session';
import { Preview } from '../website/PreviewDialog';
import { useWebsite } from '../website/use-website';
import { Columns, FormEnd, FormFields, LinesControl, PairField, PictureField } from './fields';
import { PublishBar } from './PublishBar';
import { CONTENT_TEXT, TEMPLATE_FIELDS } from './texts';
import { useEntityForm, type Form } from './use-form';

const SECTIONS_KEY = ['content', 'sections'];
type SectionTexts = ContentSection['texts'];

/** A query with its waiting and failed states. */
function Loaded<Data>({
  query,
  children,
}: {
  query: { data: Data | undefined; isError: boolean; refetch: () => unknown };
  children: (data: Data) => ReactNode;
}) {
  const errorText = useText(ERROR_TEXT);
  if (query.data !== undefined) return children(query.data);
  return (
    <Card>
      {query.isError ? (
        <ErrorState title={errorText.failed} onRetry={() => void query.refetch()} />
      ) : (
        <LoadingRows />
      )}
    </Card>
  );
}
const useSections = () =>
  useQuery({
    queryKey: SECTIONS_KEY,
    queryFn: ({ signal }) => api('/v1/content/sections', contentSectionsSchema, { signal }),
  });

function useSaveSection(section: ContentSection) {
  const client = useQueryClient();
  return async (change: { isVisible?: boolean; texts?: SectionTexts; seenAt?: string }) => {
    const { isVisible, texts, updatedAt: seenAt } = section;
    try {
      return await send('PUT', `/v1/content/sections/${section.id}`, contentSectionSchema, {
        isVisible,
        texts,
        seenAt,
        ...change,
      });
    } finally {
      await refreshAll(client);
    }
  };
}

function SectionCard({
  section,
  rows,
  hint,
  switchLabel,
}: {
  section: ContentSection;
  rows?: number;
  hint?: string;
  switchLabel?: string;
}) {
  const text = useText(CONTENT_TEXT);
  const errorText = useText(ERROR_TEXT);
  const name = text.sections[section.id];
  const save = useSaveSection(section);
  const form = useEntityForm<SectionTexts>(
    { values: section.texts, updatedAt: section.updatedAt },
    async (texts, seenAt) => {
      const saved = await save({ texts, seenAt });
      return { values: saved.texts, updatedAt: saved.updatedAt };
    },
  );
  const { fields, canHide } = CONTENT_SECTIONS[section.id];

  async function show(isVisible: boolean) {
    try {
      await save({ isVisible });
    } catch {
      toast.error(errorText.notSaved);
    }
  }
  return (
    <Card>
      <CardHeader
        title={name}
        actions={
          canHide && (
            <Switch
              aria-label={switchLabel ?? text.sectionShown(name)}
              checked={section.isVisible}
              // The policy can only be shown when it has a text in both languages
              disabled={
                section.id === 'privacy-policy' &&
                !section.isVisible &&
                LANGUAGES.some((language) => !section.texts.body?.[language])
              }
              onCheckedChange={(isVisible) => void show(isVisible)}
            />
          )
        }
      />
      {fields.length > 0 && (
        <CardBody>
          <form
            noValidate
            onSubmit={(event) => void form.submit(event)}
            className="flex flex-col gap-5"
          >
            <FormFields isSaving={form.isSaving}>
              {fields.map((field) => (
                <PairField
                  key={field}
                  label={text.fields[field] ?? field}
                  value={form.values[field] ?? { ar: '', en: '' }}
                  onChange={(pair) => form.set(field, pair)}
                  errors={form.errors}
                  path={(language) => `texts.${field}.${language}`}
                  rows={rows ?? (field === 'title' || field === 'tagline' ? 1 : 3)}
                  {...(hint ? { hint } : {})}
                />
              ))}
            </FormFields>
            <FormEnd form={form} />
          </form>
        </CardBody>
      )}
    </Card>
  );
}

function Sections({
  page,
  body,
  ...card
}: {
  page: 'home' | 'company' | 'privacy';
  body: string;
  rows?: number;
  hint?: string;
  switchLabel?: string;
}) {
  const sections = useSections();
  const isOnPage = (id: SectionId) => CONTENT_SECTIONS[id].page === page;
  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-160 text-muted-foreground">{body}</p>
      <Loaded query={sections}>
        {(data) =>
          data.sections
            .filter(({ id }) => isOnPage(id))
            .map((section) => <SectionCard key={section.id} section={section} {...card} />)
        }
      </Loaded>
    </div>
  );
}

// ---- Texts of one template ----

type Texts = Record<string, TextTree>;
type TemplateValues = {
  ar: Texts;
  en: Texts;
  pictures: Record<string, string | null>;
  order: OrderedSection[];
};
const toValues = ({ ar, en, pictures, order }: TemplateContent): TemplateValues => ({
  ar,
  en,
  pictures: Object.fromEntries(
    Object.entries(pictures).map(([place, picture]) => [place, picture?.id ?? null]),
  ),
  order,
});
const isLong = (name: string) => /(Body|Note|body|action)$/.test(name);
const isText = (value: TextTree | undefined): value is string => typeof value === 'string';

/** Draws the fields of a group of texts from the texts themselves. */
function TextFields({
  ar,
  en,
  path,
  errors,
  onChange,
}: {
  ar: Texts;
  en: Texts;
  /** The place of this group, such as "parts.1.". */
  path: string;
  errors: Record<string, string>;
  onChange: (name: string, language: Language, value: TextTree) => void;
}) {
  const text = useText(CONTENT_TEXT);
  const labels = useText(TEMPLATE_FIELDS);
  return Object.keys(ar).map((name) => {
    const label = labels[name] ?? name;
    const pair = { ar: ar[name], en: en[name] };
    if (isText(pair.ar) && isText(pair.en)) {
      return (
        <PairField
          key={name}
          label={label}
          value={{ ar: pair.ar, en: pair.en }}
          onChange={(next) => {
            for (const language of LANGUAGES) {
              if (next[language] !== pair[language]) onChange(name, language, next[language]);
            }
          }}
          errors={errors}
          path={(language) => `${language}.${path}${name}`}
          {...(isLong(name) ? { rows: 3 } : {})}
        />
      );
    }
    if (!Array.isArray(pair.ar) || !Array.isArray(pair.en)) return null;
    const lists = { ar: pair.ar, en: pair.en };
    if (lists.ar.every(isText) && lists.en.every(isText)) {
      return (
        <Columns key={name}>
          {LANGUAGES.map((language) => {
            const place = `${language}.${path}${name}`;
            const problem = Object.entries(errors).find(([field]) => field.startsWith(place));
            return (
              <Field
                key={language}
                label={text.inLanguage(label, text[language])}
                hint={text.oneEach}
                error={problem?.[1]}
              >
                {(control) => (
                  <LinesControl
                    control={control}
                    language={language}
                    value={lists[language] as string[]}
                    onChange={(lines) => onChange(name, language, lines)}
                  />
                )}
              </Field>
            );
          })}
        </Columns>
      );
    }
    return lists.ar.map((group, index) => (
      <fieldset key={`${name} ${index}`} className="flex flex-col gap-4 border-t pt-4">
        <legend className="float-start mb-4 w-full font-semibold">
          {text.item(label, index + 1)}
        </legend>
        <TextFields
          ar={group as Texts}
          en={lists.en[index] as Texts}
          path={`${path}${name}.${index}.`}
          errors={errors}
          onChange={(field, language, value) =>
            onChange(
              name,
              language,
              lists[language].map((item, at) =>
                at === index ? { ...(item as Texts), [field]: value } : item,
              ),
            )
          }
        />
      </fieldset>
    ));
  });
}

function SectionOrder({ form }: { form: Form<TemplateValues> }) {
  const text = useText(CONTENT_TEXT);
  const { order } = form.values;
  function move(from: number, by: 1 | -1) {
    const next = [...order];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(from + by, 0, moved);
    form.set('order', next);
  }
  return (
    <fieldset>
      <legend className="mb-2 text-small font-medium">{text.fields.order}</legend>
      <ol className="rounded-md border">
        {order.map((section, index) => {
          const name = text.ordered[section];
          const [isFirst, isLast] = [index === 0, index === order.length - 1];
          return (
            <li
              key={section}
              className="flex items-center gap-1 border-b ps-4 pe-1 last:border-b-0"
            >
              <span className="flex-1">
                {index + 1}. {name}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={text.up(name)}
                aria-disabled={isFirst}
                className={cn(isFirst && 'opacity-30')}
                onClick={() => !isFirst && move(index, -1)}
              >
                <ChevronUp aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={text.down(name)}
                aria-disabled={isLast}
                className={cn(isLast && 'opacity-30')}
                onClick={() => !isLast && move(index, 1)}
              >
                <ChevronDown aria-hidden />
              </Button>
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}

function TemplateForm({ content }: { content: TemplateContent }) {
  const text = useText(CONTENT_TEXT);
  const client = useQueryClient();
  const form = useEntityForm<TemplateValues>(
    { values: toValues(content), updatedAt: content.updatedAt },
    async (values, seenAt) => {
      const path = `/v1/content/templates/${content.id}`;
      try {
        const saved = await send('PUT', path, templateContentSchema, { ...values, seenAt });
        return { values: toValues(saved), updatedAt: saved.updatedAt };
      } finally {
        await refreshAll(client);
      }
    },
  );
  const { values } = form;
  return (
    <Card>
      <CardHeader title={text.templates[content.id]} />
      <CardBody>
        <form
          noValidate
          onSubmit={(event) => void form.submit(event)}
          className="flex flex-col gap-5"
        >
          <FormFields isSaving={form.isSaving}>
            {Object.keys(values.pictures).map((place) => (
              <PictureField
                key={place}
                label={text.places[place] ?? place}
                stored={content.pictures[place] ?? null}
                value={values.pictures[place] ?? null}
                onChange={(id) => form.set('pictures', { ...values.pictures, [place]: id })}
                folder="website"
                error={form.errors[`pictures.${place}`]}
                {...(text.placeHints[place] ? { hint: text.placeHints[place] } : {})}
              />
            ))}
            <TextFields
              ar={values.ar}
              en={values.en}
              path=""
              errors={form.errors}
              onChange={(name, language, value) =>
                form.set(language, { ...values[language], [name]: value })
              }
            />
            <SectionOrder form={form} />
          </FormFields>
          <FormEnd form={form} />
        </form>
      </CardBody>
    </Card>
  );
}

function TemplateTexts() {
  const text = useText(CONTENT_TEXT);
  const [params, setParams] = useSearchParams();
  const website = useWebsite();
  const canPreview = useSession().permissions.includes('content.publish');
  // The form needs its width, so the preview is only for large screens. Smaller ones have the button
  const hasRoom = useMediaQuery('(min-width: 1536px)');
  const wanted = params.get('template');
  const id: TemplateId | undefined =
    TEMPLATE_IDS.find((known) => known === wanted) ?? website.data?.active;
  const content = useQuery({
    queryKey: ['content', 'template', id],
    queryFn: ({ signal }) => api(`/v1/content/templates/${id}`, templateContentSchema, { signal }),
    enabled: id !== undefined,
  });
  const template = website.data?.templates.find((item) => item.id === id);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Field label={text.templateChoice} className="w-full sm:w-72">
          {(control) => (
            <Select
              {...control}
              value={id ?? ''}
              onValueChange={(next) => setParams({ tab: 'template', template: next })}
              options={TEMPLATE_IDS.map((value) => ({ value, label: text.templates[value] }))}
            />
          )}
        </Field>
        <p className="text-muted-foreground">{text.templateBody}</p>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 2xl:grid-cols-2">
        <Loaded
          query={{
            data: content.data,
            isError: content.isError || (id === undefined && website.isError),
            // Without an id, only the website can tell which template to load
            refetch: () => (id === undefined ? website.refetch() : content.refetch()),
          }}
        >
          {(data) => <TemplateForm key={data.id} content={data} />}
        </Loaded>
        {hasRoom && canPreview && template && (
          <Card className="sticky top-23">
            <CardHeader title={text.livePreview} />
            <CardBody className="h-[calc(100dvh-270px)] min-h-120">
              <Preview
                key={template.id}
                draft
                template={template}
                // Draws the page again after each save
                version={content.data?.updatedAt ?? ''}
              />
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

export function ContentScreen() {
  const text = useText(CONTENT_TEXT);
  const [params, setParams] = useSearchParams();
  return (
    <>
      <PageHeader title={text.contentTitle} description={text.contentBody} />
      <PublishBar />
      <Tabs
        label={text.contentTitle}
        value={params.get('tab') ?? 'sections'}
        onValueChange={(tab) => setParams({ tab })}
        tabs={[
          {
            value: 'sections',
            label: text.tabs.sections,
            content: <Sections page="home" body={text.sectionsBody} />,
          },
          { value: 'template', label: text.tabs.template, content: <TemplateTexts /> },
          {
            value: 'about',
            label: text.tabs.about,
            content: <Sections page="company" body={text.aboutBody} rows={4} />,
          },
          {
            value: 'privacy',
            label: text.tabs.privacy,
            content: (
              <Sections
                page="privacy"
                body={text.privacyBody}
                rows={16}
                hint={text.privacyFormat}
                switchLabel={text.privacyShown}
              />
            ),
          },
        ]}
      />
    </>
  );
}
