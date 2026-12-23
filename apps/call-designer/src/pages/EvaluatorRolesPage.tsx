import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  callWorkflowCheckKey,
  callWorkflowDescriptionKey,
  CallProposalRolesSection,
  RoleUseField,
} from 'waldur-proposals';

import { EvaluatorPicksCard } from '../components/EvaluatorPicksCard';
import { EditableCall, isArchived, useCall } from '../queries';
import { useConfigureStep } from '../stepConfig';

/**
 * The evaluator roles a call gives on each of its proposals, with the steps
 * that assign them, are completed by their holders or take contributions
 * from them.
 */
export const EvaluatorRolesPage = ({ call }: { call: EditableCall }) => {
  const full = useCall(call.uuid);
  const configure = useConfigureStep(call);
  const queryClient = useQueryClient();

  const openStep = useCallback(
    (step: CallWorkflowStep, field: RoleUseField) =>
      void configure?.({ uuid: step.uuid }, 'participants', field),
    [configure],
  );

  // The workflow check reads the roles: which no step assigns, which the
  // call cannot staff.
  const rolesChanged = useCallback(() => {
    for (const queryKey of [
      callWorkflowCheckKey(call.uuid),
      callWorkflowDescriptionKey(call.uuid),
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [queryClient, call.uuid]);

  return (
    <Page>
      <PageHeader
        title={translate('Evaluator roles')}
        description={translate(
          'The roles people hold on each proposal to {call}, such as a rapporteur or a panel chair. Steps assign them, are completed by their holders or take contributions from them.',
          { call: call.name },
        )}
      />
      <QueryState
        query={full}
        errorTitle={translate('Could not load the call')}
      >
        {() => (
          <>
            <EvaluatorPicksCard call={full.data} />
            <CallProposalRolesSection
              call={full.data}
              isReadOnly={isArchived(full.data)}
              showUsedBy
              onOpenStep={configure ? openStep : undefined}
              onChanged={rolesChanged}
            />
          </>
        )}
      </QueryState>
    </Page>
  );
};
