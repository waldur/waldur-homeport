import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  proposalProposalsResubmissionCandidatesList,
  proposalProposalsSetResubmission,
  ResubmittedProposal,
} from 'waldur-js-client';

import { FormField, FormLabel, FormText, Select } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Proposal } from '@/proposals/types';

/** An earlier proposal as its applicant tells it from their others. */
export const earlierProposalLabel = (earlier: ResubmittedProposal): string => {
  const where = [earlier.call_name, earlier.round_name]
    .filter(Boolean)
    .join(', ');
  return earlier.submitted_at
    ? translate('{name} ({where}, submitted {date})', {
        name: earlier.name,
        where,
        date: formatDate(earlier.submitted_at),
      })
    : translate('{name} ({where})', { name: earlier.name, where });
};

/**
 * On a draft of a call that evaluates resubmissions against the earlier
 * report: which of the team's earlier proposals this one resubmits. Saved at
 * once, apart from the form. Not shown when there is none to name.
 */
export const ResubmissionField: FC<{
  proposal: Proposal;
  refetch?(): void;
}> = ({ proposal, refetch }) => {
  const queryKey = ['ResubmissionCandidates', proposal.uuid];
  const { data: candidates } = useQuery({
    queryKey,
    queryFn: () =>
      proposalProposalsResubmissionCandidatesList({
        path: { uuid: proposal.uuid },
      }).then((response) => response.data ?? []),
    enabled: proposal.state === 'draft',
    refetchOnWindowFocus: false,
  });
  const options = useMemo(() => {
    const named = proposal.resubmission_of;
    const offered = candidates ?? [];
    // The one named stays shown, whatever became of it since.
    return (
      named && !offered.some((earlier) => earlier.uuid === named.uuid)
        ? [named, ...offered]
        : offered
    ).map((earlier) => ({
      value: earlier.uuid,
      label: earlierProposalLabel(earlier),
    }));
  }, [candidates, proposal.resubmission_of]);

  const name = useManagedMutation<any, any, string | null>({
    mutationFn: (uuid) =>
      proposalProposalsSetResubmission({
        path: { uuid: proposal.uuid },
        body: { resubmission_of: uuid },
      }),
    successMessage: translate('The earlier proposal has been saved.'),
    errorMessage: translate('Unable to save the earlier proposal.'),
    refetch,
    closeModal: false,
    invalidateQueries: [{ queryKey }],
  });

  if (proposal.state !== 'draft' || !options.length) return null;
  const current = name.isPending
    ? name.variables
    : (proposal.resubmission_of?.uuid ?? null);
  return (
    <FormField className="mb-7" data-testid="resubmission-field">
      <FormLabel>{translate('Resubmission of an earlier proposal')}</FormLabel>
      <Select
        options={options}
        value={options.find((option) => option.value === current) ?? null}
        onChange={(option: any) => name.mutate(option?.value ?? null)}
        isClearable
        isDisabled={name.isPending}
        placeholder={translate('Not a resubmission')}
      />
      <FormText>
        {translate(
          'If you resubmit a proposal that was not awarded, pick it here. The call team confirms it, and the evaluators then read the earlier report beside the new one.',
        )}
      </FormText>
    </FormField>
  );
};
