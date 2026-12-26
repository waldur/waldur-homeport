import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { proposalProposalsListUsersList } from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { translate } from '@/i18n';
import { RoleEnum } from '@/permissions/enums';
import { Proposal } from '@/proposals/types';

import { proposalManagersKey } from './proposalManagers';

type HandedOverProposal = Pick<Proposal, 'uuid'> &
  Partial<Pick<Proposal, 'call_single_proposal_manager'>>;

/**
 * On a call with one proposal manager per proposal, giving someone the
 * manager role takes it from whoever holds it. Said before that happens.
 */
export const ManagerHandOverHint: FC<{
  proposal: HandedOverProposal;
  /** The roles chosen in the dialog so far. */
  roleNames: Array<string | undefined>;
  /** By an invitation: nothing changes until it is accepted. */
  invited?: boolean;
  className?: string;
}> = ({ proposal, roleNames, invited, className = 'mt-2.5' }) => {
  const applies =
    Boolean(proposal?.call_single_proposal_manager) &&
    roleNames.includes(RoleEnum.PROPOSAL_MANAGER);
  const { data: managers } = useQuery({
    queryKey: [...proposalManagersKey(proposal?.uuid), 'names'],
    queryFn: () =>
      proposalProposalsListUsersList({
        path: { uuid: proposal.uuid },
        query: { role: [RoleEnum.PROPOSAL_MANAGER] },
      }).then((response) =>
        response.data.map((row) => row.user_full_name || row.user_username),
      ),
    enabled: applies,
    refetchOnWindowFocus: false,
    // Without the name the warning still stands.
    meta: { skipGlobalErrorRedirect: true },
  });
  if (!applies) {
    return null;
  }
  const manager =
    managers?.join(', ') || translate('The current proposal manager');
  return (
    <AlertItem
      variant="warning"
      type="floating"
      className={className}
      title={translate('This hands the proposal over')}
      body={
        invited
          ? translate(
              'A proposal of this call has one proposal manager. Whoever accepts the invitation becomes its manager and applicant. {manager} stays on the team as a proposal administrator, and other open invitations to manage it are canceled.',
              { manager },
            )
          : translate(
              'A proposal of this call has one proposal manager. The new one becomes its applicant. {manager} stays on the team as a proposal administrator, and open invitations to manage it are canceled.',
              { manager },
            )
      }
    />
  );
};
