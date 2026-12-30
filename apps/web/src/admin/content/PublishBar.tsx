import { Button } from '@prime/design-system';
import { Eye } from 'lucide-react';
import { useState } from 'react';
import { useText } from '../../lib/i18n';
import { useSession } from '../session';
import { PreviewDialog } from '../website/PreviewDialog';
import { usePublish, useWebsite, type Template } from '../website/use-website';
import { CONTENT_TEXT } from './texts';

/** Above every content screen, for as long as visitors do not see the saved changes. */
export function PublishBar() {
  const { permissions } = useSession();
  return permissions.includes('content.publish') ? <Bar /> : null;
}
function Bar() {
  const text = useText(CONTENT_TEXT);
  const website = useWebsite();
  const publish = usePublish();
  const [shown, setShown] = useState<Template | null>(null);
  const { data } = website;
  const active = data?.templates.find(({ id }) => id === data.active);
  const button = (
    <Button variant="primary" loading={publish.isPending} onClick={() => publish.mutate()}>
      {text.publish}
    </Button>
  );
  return (
    // Always there, so screen readers hear when something appears in it
    <div role="status" className="empty:sr-only">
      {data?.hasChanges && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-4">
          <p className="font-semibold">{text.changes}</p>
          <div className="flex flex-wrap gap-2.5">
            {active && (
              <Button onClick={() => setShown(active)}>
                <Eye aria-hidden />
                {text.previewDraft}
              </Button>
            )}
            {button}
          </div>
        </div>
      )}
      <PreviewDialog
        template={shown}
        draft
        footer={shown && button}
        onClose={() => setShown(null)}
      />
    </div>
  );
}
