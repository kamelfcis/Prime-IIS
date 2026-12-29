import { ErrorState, LoadingRows, UiProvider } from '@prime/design-system';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useDocument } from '../lib/i18n';
import { ERROR_TEXT } from './errors';
import { FirstPasswordScreen } from './FirstPasswordScreen';
import { SessionContext, useMe } from './session';
import { useSignedOutLanguage } from './use-signed-out-language';

/** Shows the dashboard to signed-in users and the sign-in page to everyone else. */
export function RequireSession() {
  const me = useMe();
  const location = useLocation();
  const [language] = useSignedOutLanguage();
  useDocument(me.data?.language ?? language, 'dashboard');

  if (me.data === undefined) {
    return (
      <UiProvider language={language}>
        <main id="content" className="mx-auto w-full max-w-160 py-20">
          <title>PRIME IIS</title>
          {me.isError ? (
            <ErrorState
              title={ERROR_TEXT[language].unreachable}
              onRetry={() => void me.refetch()}
            />
          ) : (
            <LoadingRows />
          )}
        </main>
      </UiProvider>
    );
  }
  if (!me.data) {
    // Kept in the browser history, not in the address, so nobody can send a link that leads away
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  return (
    <SessionContext value={me.data}>
      {me.data.mustChangePassword ? <FirstPasswordScreen /> : <Outlet />}
    </SessionContext>
  );
}
