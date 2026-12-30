import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { useRoutes } from 'react-router';
import { createQueryClient } from '../lib/query-client';
import { adminRoutes } from './routes';

/** Visitors of the website never download the dashboard, nor the library that loads its data. */
export function AdminApp() {
  const [client] = useState(createQueryClient);
  return (
    <QueryClientProvider client={client}>
      <meta name="robots" content="noindex" />
      {useRoutes(adminRoutes)}
    </QueryClientProvider>
  );
}
