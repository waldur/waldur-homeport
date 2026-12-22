import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { ProposalFieldsSection } from 'waldur-proposals';

import { EditableCall, isArchived, useProjectDetailsFields } from '../queries';

/**
 * The first part of every application, as the portal's Application form tab
 * sets it, so a call manager need not leave the app to change it.
 */
export const ProjectDetailsPage = ({ call }: { call: EditableCall }) => {
  const fields = useProjectDetailsFields(call.uuid);
  return (
    <Page>
      <PageHeader
        title={translate('Project details')}
        description={translate(
          'The first part of every application to {call}: which of the project’s details applicants give, and in which formats they upload supporting documents.',
          { call: call.name },
        )}
      />
      <QueryState
        query={fields}
        errorTitle={translate('Could not load the Project details fields')}
      >
        {() => (
          <ProposalFieldsSection
            call={fields.data}
            isReadOnly={isArchived(call)}
            // The promise, so a save waits for the new values before its
            // dialog closes.
            refetch={fields.refetch}
          />
        )}
      </QueryState>
    </Page>
  );
};
