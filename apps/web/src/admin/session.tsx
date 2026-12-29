import { toast } from '@prime/design-system';
import { meSchema, type Me, type Preferences } from '@prime/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use } from 'react';
import { api, ApiError, noAnswer, send } from '../lib/api';
import { forgetSession, ME_KEY } from '../lib/query-client';
import { ERROR_TEXT } from './errors';
import { useSignedOutLanguage } from './use-signed-out-language';

export const SessionContext = createContext<Me | null>(null);

/** The signed-in user. Only for screens inside RequireSession. */
export function useSession(): Me {
  const me = use(SessionContext);
  if (!me) throw new Error('useSession needs RequireSession around it');
  return me;
}

async function loadMe({ signal }: { signal: AbortSignal }): Promise<Me | null> {
  try {
    return await api('/v1/auth/me', meSchema, { signal });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'unauthenticated') return null;
    throw error;
  }
}
export const useMe = () => useQuery({ queryKey: ME_KEY, queryFn: loadMe, staleTime: 5 * 60_000 });

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => send('POST', '/v1/auth/logout', noAnswer),
    onSuccess: () => forgetSession(client),
  });
}

/** Changes the screen at once and stores the choice in the account. */
export function useSavePreferences() {
  const client = useQueryClient();
  const { language } = useSession();
  const [, rememberLanguage] = useSignedOutLanguage();
  const { mutate } = useMutation({
    mutationFn: (change: Preferences) => send('PATCH', '/v1/auth/me', meSchema, change),
    onMutate: (change) => {
      if (change.language) rememberLanguage(change.language);
      client.setQueryData<Me | null>(ME_KEY, (me) =>
        me
          ? {
              ...me,
              language: change.language ?? me.language,
              sidebar: change.sidebar ?? me.sidebar,
            }
          : null,
      );
    },
    onError: () => toast.error(ERROR_TEXT[language].notSaved),
  });
  return mutate;
}
