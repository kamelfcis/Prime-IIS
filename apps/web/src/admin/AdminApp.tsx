import { useRoutes } from 'react-router';
import { adminRoutes } from './routes';

export function AdminApp() {
  return useRoutes(adminRoutes);
}
