import { Card, EmptyState, useUiLanguage } from '@prime/design-system';
import { useText } from '../lib/i18n';
import { PlannedIcon, type AdminScreen } from './navigation';
import { PageHeader } from './PageHeader';
import { ADMIN_TEXT } from './texts';

/** Says honestly that a screen does not exist yet. Each phase replaces its own. */
export function PlannedScreen({ screen }: { screen: AdminScreen }) {
  const text = useText(ADMIN_TEXT);
  return (
    <>
      <PageHeader title={screen.label[useUiLanguage()]} />
      <Card>
        <EmptyState icon={PlannedIcon} title={text.planned} body={text.plannedBody(screen.phase)} />
      </Card>
    </>
  );
}
