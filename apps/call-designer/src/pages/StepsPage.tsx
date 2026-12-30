import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  StepNotificationsActionProps,
  WorkflowStepsSection,
} from 'waldur-proposals';
import { AppLink, buttonVariants, MenuActionItem } from 'waldur-ui';

import { EditableCall, isArchived, useCall } from '../queries';
import {
  checksHref,
  leaveTo,
  notificationsHref,
  stepFormHref,
} from '../router';

/** Opens the rules of the step's mail on the Notifications page. */
const OpenNotifications = ({ row, call }: StepNotificationsActionProps) => (
  <MenuActionItem
    label={translate('Notifications')}
    action={() => void leaveTo(notificationsHref(call.uuid, row.key))}
    iconNode={<EnvelopeSimpleIcon weight="bold" />}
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
            notificationsAction={OpenNotifications}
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
