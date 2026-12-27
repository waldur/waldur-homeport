import { FC, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { ProtectedCall as Call } from 'waldur-js-client';
import { AlertItem, BaseButton, LoadingSpinner } from 'waldur-ui';

import {
  diffSummary,
  WorkflowDiffView,
} from '../workflow-check/WorkflowDiffView';
import { useCallWorkflowDiff } from '../workflow-description/queries';

import { hasNewerTemplate } from './templateChanges';

/** Says that the call's template has changed since the call was given it, and
 * shows what changed. Nothing while the call has its latest version. */
export const TemplateUpdateNotice: FC<{ call: Call }> = ({ call }) => {
  const [shown, setShown] = useState(false);
  const newer = hasNewerTemplate(call);
  const update = useCallWorkflowDiff(
    call.uuid,
    'template',
    'template_latest',
    newer && shown,
  );
  if (!newer) return null;
  return (
    <>
      <AlertItem
        variant="info"
        className="mb-3"
        title={translate(
          'The template "{name}" has changed since: this call has version {version}, the latest is version {latest}.',
          {
            name: call.template_name,
            latest: call.template_latest_version,
            version: call.template_version,
          },
        )}
        actions={
          <BaseButton
            variant="tertiary"
            size="sm"
            label={
              shown
                ? translate("Hide the template's changes")
                : translate("Show the template's changes")
            }
            onClick={() => setShown((value) => !value)}
          />
        }
      />
      {shown && (
        <div className="mb-5">
          <h5 className="mb-1">
            {translate("The template's own changes since")}
          </h5>
          {update.isLoading ? (
            <LoadingSpinner />
          ) : update.data ? (
            <>
              <p className="text-quaternary">
                {diffSummary(update.data.changes)}
              </p>
              <WorkflowDiffView
                changes={update.data.changes}
                table="TemplateUpdateDiff"
              />
            </>
          ) : (
            <p className="text-quaternary mb-0">
              {translate(
                "Could not load the template's changes. It may no longer be published.",
              )}
            </p>
          )}
        </div>
      )}
    </>
  );
};
