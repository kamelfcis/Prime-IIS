import '@prime/design-system/styles.css';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { routes } from './app/routes';
import { readFinishedPage } from './site/finished-page';
import { rememberSite } from './site/site-data';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

const page = readFinishedPage();
if (page) rememberSite(page.site);

const app = (
  <StrictMode>
    <RouterProvider router={createBrowserRouter(routes)} />
  </StrictMode>
);
// The page for a wrong address is drawn once for all of them, so its links can differ
if (page?.path === window.location.pathname) hydrateRoot(root, app);
else createRoot(root).render(app);
