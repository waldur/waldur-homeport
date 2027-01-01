import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Proposal } from 'waldur-js-client';

import { complianceFieldName } from '../stepForm/answers';

import { isFieldEditable, isPartEditable } from './changeRequests';
import { proposalChecklistKey } from './formAnswers';
import { holdsKeptInTab, isKeptInTab, KeptInTab } from './KeptInTab';
import { useProposalDraft } from './useProposalDraft';

const DETAIL_FIELDS = [
  'name',
  'description',
  'project_summary',
  'science_fields',
  'contact_emails',
  'requested_duration_months',
];

/** Keeps the proposal form's own fields in the tab until they are saved:
 * those the applicant may edit now, files left out. */
export const KeptDraft = ({
  storageKey,
  proposal,
  checklist,
}: {
  storageKey: string;
  proposal: Proposal;
  /** As read under `proposalChecklistKey`. */
  checklist: ReturnType<typeof useProposalDraft>['checklistData'];
}) => {
  const queryClient = useQueryClient();
  const checklistKey = proposalChecklistKey(proposal.uuid);
  // The form may open on answers read a while ago; what was typed is brought
  // back over the answers as they are now.
  useEffect(() => {
    if (!holdsKeptInTab(storageKey)) return;
    queryClient.refetchQueries(
      { queryKey: checklistKey },
      { cancelRefetch: false },
    );
    // Once, as the form opens.
  }, []);
  return (
    <KeptInTab
      storageKey={storageKey}
      fields={[
        ...DETAIL_FIELDS.filter((name) => isFieldEditable(proposal, name)),
        ...(isPartEditable(proposal, 'compliance')
          ? (checklist?.questions ?? [])
              .filter(isKeptInTab)
              .map(complianceFieldName)
          : []),
      ]}
      reads={[
        { queryKey: ['Proposal', proposal.uuid], data: proposal },
        { queryKey: checklistKey, data: checklist },
      ]}
    />
  );
};
