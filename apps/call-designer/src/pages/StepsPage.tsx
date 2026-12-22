import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  StepNotificationsActionProps,
  WorkflowStepsSection,
} from 'waldur-proposals';
import { AppLink, buttonVariants, MenuActionItem } from 'waldur-ui';

import { callValidationUrl } from '../links';
import { EditableCall, isArchived, useCall } from '../queries';
import { checksHref, stepFormHref } from '../router';

/**
 * The step's mail is set in the portal until the app has a page for it: its
 * Validation page lists the rules of every step's mail.
 */
const NotificationsInPortal = ({ call }: StepNotificationsActionProps) => (
  <MenuActionItem
    label={translate('Notifications')}
    action={() =>
      window.location.assign(callValidationUrl(call.uuid, 'notifications'))
    }
    iconNode={<ArrowSquareOutIcon weight="bold" />}
    tooltip={translate('The rules of the mail each step sends, in the portal.')}
  />
);

/** A call's workflow steps, set as in the portal's Steps & settings tab. */
export const StepsPage = ({ call }: { call: EditableCall }) => {
  const full = useCall(call.uuid);
  const formHref = useCallback(
    (step: CallWorkflowStep) => stepFormHref(call.uuid, step.uuid),
    [call.uuid],
  );
  return (
    <Page>
      <PageHeader
        title={translate('Steps')}
        description={translate(
          'The steps a proposal to {call} goes through, in the order they run: who completes each, for how long, and what follows. Open a step to see its settings; its form is edited in Step forms.',
          { call: call.name },
        )}
      />
      <QueryState
        query={full}
        errorTitle={translate('Could not load the call')}
      >
        {() => (
          <WorkflowStepsSection
            call={full.data}
            isReadOnly={isArchived(full.data)}
            hideTitle
            stepFormHref={formHref}
            notificationsAction={NotificationsInPortal}
            checkAction={
              <AppLink
                to={checksHref(call.uuid)}
                className={buttonVariants({ variant: 'tertiary', size: 'sm' })}
              >
                {translate('Open checks')}
              </AppLink>
            }
          />
        )}
      </QueryState>
    </Page>
  );
};
