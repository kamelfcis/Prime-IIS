import {
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  Select,
  Tabs,
  Textarea,
} from '@prime/design-system';
import {
  CARD_QR_MODES,
  companySchema,
  LANGUAGES,
  QUOTE_CURRENCIES,
  seoSchema,
  type Company,
  type CompanyInput,
  type Seo,
  type SeoInput,
} from '@prime/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { api, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { ERROR_TEXT } from '../errors';
import { PageHeader } from '../PageHeader';
import { Columns, FormEnd, FormFields, PairField, PictureField, TextControl } from './fields';
import { SocialLinks } from './item-screens';
import { PublishBar } from './PublishBar';
import { CONTENT_TEXT } from './texts';
import { useEntityForm } from './use-form';

function Loading({ isError, onRetry }: { isError: boolean; onRetry: () => void }) {
  const errorText = useText(ERROR_TEXT);
  return (
    <Card>
      {isError ? <ErrorState title={errorText.failed} onRetry={onRetry} /> : <LoadingRows />}
    </Card>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="flex flex-col gap-5">{children}</CardBody>
    </Card>
  );
}

function CompanyForm({ company }: { company: Company }) {
  const text = useText(CONTENT_TEXT);
  const client = useQueryClient();
  const form = useEntityForm<CompanyInput>(company, async (values, seenAt) => {
    try {
      return await send('PUT', '/v1/settings/company', companySchema, { ...values, seenAt });
    } finally {
      await refreshAll(client);
    }
  });
  const { values, errors, set } = form;

  type TextName = {
    [Name in keyof CompanyInput]: CompanyInput[Name] extends string | null ? Name : never;
  }[keyof CompanyInput];
  const single = (
    name: TextName,
    {
      type = 'text',
      rows,
      hint,
      required = false,
    }: Partial<{
      type: string;
      rows: number;
      hint: string;
      required: boolean;
    }> = {},
  ) => (
    <Field
      label={text.fields[name] ?? name}
      error={errors[name]}
      required={required}
      {...(hint ? { hint } : {})}
    >
      {(control) => {
        const props = {
          ...control,
          value: values[name] ?? '',
          onChange: (event: { target: { value: string } }) =>
            set(name, (event.target.value || null) as CompanyInput[TextName]),
        };
        return rows ? <Textarea {...props} rows={rows} /> : <Input {...props} type={type} />;
      }}
    </Field>
  );

  return (
    <form noValidate onSubmit={(event) => void form.submit(event)} className="flex flex-col gap-5">
      <FormFields isSaving={form.isSaving}>
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          <Group title={text.groups.company}>
            {single('name', { required: true })}
            <PairField
              label={text.fields.fullName ?? ''}
              value={{ ar: values.fullNameAr ?? '', en: values.fullNameEn }}
              onChange={({ ar, en }) => {
                set('fullNameAr', ar || null);
                set('fullNameEn', en);
              }}
              errors={errors}
              path={(language) => (language === 'ar' ? 'fullNameAr' : 'fullNameEn')}
            />
            {single('website', { type: 'url' })}
          </Group>
          <Group title={text.groups.contact}>
            <p className="text-small text-muted-foreground">{text.contactHint}</p>
            <Columns>
              {single('phone', { type: 'tel', hint: text.phoneHint })}
              {single('whatsapp', { type: 'tel', hint: text.phoneHint })}
              {single('email', { type: 'email' })}
              {single('salesEmail', { type: 'email' })}
            </Columns>
            <PairField
              rows={2}
              label={text.fields.address ?? ''}
              value={{ ar: values.addressAr ?? '', en: values.addressEn ?? '' }}
              onChange={({ ar, en }) => {
                set('addressAr', ar || null);
                set('addressEn', en || null);
              }}
              errors={errors}
              path={(language) => (language === 'ar' ? 'addressAr' : 'addressEn')}
            />
          </Group>
          <Group title={text.groups.quotes}>
            <Columns>
              <Field label={text.fields.quoteCurrency ?? ''}>
                {(control) => (
                  <Select
                    {...control}
                    value={values.quoteCurrency}
                    onValueChange={(value) =>
                      set(
                        'quoteCurrency',
                        QUOTE_CURRENCIES.find((known) => known === value) ?? 'EGP',
                      )
                    }
                    options={QUOTE_CURRENCIES.map((value) => ({ value, label: value }))}
                  />
                )}
              </Field>
              <Field label={text.fields.quoteTaxPercent ?? ''} error={errors.quoteTaxPercent}>
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    value={Number.isNaN(values.quoteTaxPercent) ? '' : values.quoteTaxPercent}
                    onChange={(event) => set('quoteTaxPercent', event.target.valueAsNumber)}
                  />
                )}
              </Field>
            </Columns>
            {single('quoteValidity')}
            {single('quotePaymentTerms', { rows: 3 })}
            {single('quoteConditions', { rows: 4 })}
          </Group>
          <div className="flex flex-col gap-5">
            <Group title={text.groups.logos}>
              <PictureField
                label={text.fields.logoMediaId ?? ''}
                stored={company.logo}
                value={values.logoMediaId}
                onChange={(id) => set('logoMediaId', id)}
                folder="branding"
                error={errors.logoMediaId}
              />
              <PictureField
                isLight
                label={text.fields.logoReversedMediaId ?? ''}
                stored={company.logoReversed}
                value={values.logoReversedMediaId}
                onChange={(id) => set('logoReversedMediaId', id)}
                folder="branding"
                error={errors.logoReversedMediaId}
              />
            </Group>
            <Group title={text.groups.cards}>
              <Field label={text.fields.cardQrMode ?? ''}>
                {(control) => (
                  <Select
                    {...control}
                    value={values.cardQrMode}
                    onValueChange={(value) =>
                      set(
                        'cardQrMode',
                        CARD_QR_MODES.find((known) => known === value) ?? 'digital_card',
                      )
                    }
                    options={CARD_QR_MODES.map((value) => ({ value, label: text.qrModes[value] }))}
                  />
                )}
              </Field>
            </Group>
          </div>
        </div>
      </FormFields>
      <FormEnd form={form} />
    </form>
  );
}

function SeoForm({ seo }: { seo: Seo }) {
  const text = useText(CONTENT_TEXT);
  const client = useQueryClient();
  const form = useEntityForm<SeoInput>(seo, async (values, seenAt) => {
    try {
      return await send('PUT', '/v1/settings/seo', seoSchema, { ...values, seenAt });
    } finally {
      await refreshAll(client);
    }
  });
  const { values, errors, set } = form;
  return (
    <form noValidate onSubmit={(event) => void form.submit(event)} className="flex flex-col gap-5">
      <FormFields isSaving={form.isSaving}>
        <p className="max-w-160 text-muted-foreground">{text.seoBody}</p>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {LANGUAGES.map((language) => (
            <Group key={language} title={text[language]}>
              {(['title', 'description'] as const).map((name) => {
                const { length } = values[language][name];
                const isTitle = name === 'title';
                return (
                  <Field
                    key={name}
                    required
                    label={text.inLanguage(
                      isTitle ? text.seoTitle : text.seoDescription,
                      text[language],
                    )}
                    hint={isTitle ? text.seoTitleHint(length) : text.seoDescriptionHint(length)}
                    error={errors[`${language}.${name}`]}
                  >
                    {(control) => (
                      <TextControl
                        control={control}
                        language={language}
                        rows={isTitle ? undefined : 3}
                        value={values[language][name]}
                        onChange={(value) => set(language, { ...values[language], [name]: value })}
                      />
                    )}
                  </Field>
                );
              })}
            </Group>
          ))}
        </div>
        <Card>
          <CardBody>
            <PictureField
              label={text.seoPicture}
              hint={text.seoPictureHint}
              stored={seo.picture}
              value={values.mediaId}
              onChange={(id) => set('mediaId', id)}
              folder="website"
              error={errors.mediaId}
            />
          </CardBody>
        </Card>
      </FormFields>
      <FormEnd form={form} />
    </form>
  );
}

function CompanySettings() {
  const company = useQuery({
    queryKey: ['settings', 'company'],
    queryFn: ({ signal }) => api('/v1/settings/company', companySchema, { signal }),
  });
  return company.data ? (
    <CompanyForm company={company.data} />
  ) : (
    <Loading isError={company.isError} onRetry={() => void company.refetch()} />
  );
}
function SeoSettings() {
  const seo = useQuery({
    queryKey: ['settings', 'seo'],
    queryFn: ({ signal }) => api('/v1/settings/seo', seoSchema, { signal }),
  });
  return seo.data ? (
    <SeoForm seo={seo.data} />
  ) : (
    <Loading isError={seo.isError} onRetry={() => void seo.refetch()} />
  );
}

export function SettingsScreen() {
  const text = useText(CONTENT_TEXT);
  const [params, setParams] = useSearchParams();
  return (
    <>
      <PageHeader title={text.settingsTitle} description={text.settingsBody} />
      <PublishBar />
      <Tabs
        label={text.settingsTitle}
        value={params.get('tab') ?? 'company'}
        onValueChange={(tab) => setParams({ tab })}
        tabs={[
          { value: 'company', label: text.settingsTabs.company, content: <CompanySettings /> },
          {
            value: 'social',
            label: text.settingsTabs.social,
            content: (
              <div className="flex flex-col gap-5">
                <SocialLinks />
              </div>
            ),
          },
          { value: 'seo', label: text.settingsTabs.seo, content: <SeoSettings /> },
        ]}
      />
    </>
  );
}
