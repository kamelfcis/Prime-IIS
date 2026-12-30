import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

/** The signed-in user, or null. */
export const ME_KEY = ['me'];

/** Forgets the user and everything that was loaded for this user. */
export function forgetSession(client: QueryClient): void {
  client.setQueryData(ME_KEY, null);
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== ME_KEY[0] });
}

export function createQueryClient(): QueryClient {
  // The session can end at any moment. Whichever request notices it shows the sign-in page
  const onError = (error: unknown) => {
    if (!(error instanceof ApiError)) return;
    if (error.code === 'unauthenticated') forgetSession(client);
    if (error.code === 'password_change_required') {
      void client.invalidateQueries({ queryKey: ME_KEY });
    }
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Only a broken connection is worth a second try
        retry: (count, error) =>
          count < 1 && error instanceof ApiError && error.code === 'unreachable',
        retryDelay: 500,
      },
    },
  });
  return client;
}

/**
 * After a change in the dashboard. One edit shows up in many places: lists, uses of a picture,
 * numbers, and whether something can be published. Preview links stay, or open previews restart.
 */
export const refreshAll = (client: QueryClient) =>
  client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'preview-link' });
