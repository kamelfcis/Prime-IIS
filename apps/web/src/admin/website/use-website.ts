import { toast } from '@prime/design-system';
import { websiteStatusSchema, type TemplateId, type WebsiteStatus } from '@prime/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, noAnswer, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { ERROR_TEXT } from '../errors';
import { useSession } from '../session';
import { TEXT } from './texts';

const KEY = ['website'];

export const useWebsite = () =>
  useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => api('/v1/website', websiteStatusSchema, { signal }),
    // While visitors wait for the new version, look again until it is there
    refetchInterval: ({ state }) => (state.data && !state.data.isLive ? 5000 : false),
  });

export type Template = WebsiteStatus['templates'][number];
export function useTemplateName(): (template: Template) => string {
  const { language } = useSession();
  return (template) => (language === 'ar' ? template.nameAr : template.nameEn);
}

/** Activates a template, or goes back when none is named. Throws, so a dialog can stay open. */
export function useSwitchTemplate(status: WebsiteStatus) {
  const text = useText(TEXT);
  const client = useQueryClient();
  const nameOf = useTemplateName();
  const { active: current } = status;
  return async (template: TemplateId | null) => {
    try {
      const next = await send(
        'POST',
        template ? '/v1/website/activate' : '/v1/website/restore',
        websiteStatusSchema,
        template ? { template, current } : { current },
      );
      // An answer from before the switch must not arrive after it
      await client.cancelQueries({ queryKey: KEY });
      client.setQueryData(KEY, next);
      const shown = next.templates.find(({ id }) => id === next.active);
      if (shown) toast(text.activated(nameOf(shown)));
    } catch (error) {
      await client.invalidateQueries({ queryKey: KEY });
      throw error;
    }
  };
}

export function usePublish() {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => send('POST', '/v1/website/publish', noAnswer),
    onSuccess: async () => {
      await refreshAll(client);
      toast(text.published);
    },
    onError: () => void toast.error(errorText.failed),
  });
}
