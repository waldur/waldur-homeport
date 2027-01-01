import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, proposalProposalsListUsersList } from 'waldur-js-client';
import { AlertItem } from 'waldur-ui';

import { proposalAdministratorLabel, proposalManagerLabel } from '../roleNames';

import { proposalManagersKey } from './proposalManagers';
import { PROPOSAL_MANAGER_ROLE } from './teamRules';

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
    roleNames.includes(PROPOSAL_MANAGER_ROLE);
  const { data: managers } = useQuery({
    queryKey: [...proposalManagersKey(proposal?.uuid), 'names'],
    queryFn: () =>
      proposalProposalsListUsersList({
        path: { uuid: proposal.uuid },
        query: { role: [PROPOSAL_MANAGER_ROLE] },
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
  const role = proposalManagerLabel();
  const manager =
    managers?.join(', ') || translate('The current {role}', { role });
  const administrator = proposalAdministratorLabel();
  return (
    <AlertItem
      variant="warning"
      type="floating"
      className={className}
      title={translate('This hands the proposal over')}
      body={
        invited
          ? translate(
              'A proposal of this call has one {role}. Whoever accepts the invitation becomes its manager and applicant. {manager} stays on the team as {administrator}, and other open invitations to manage it are canceled.',
              { role, manager, administrator },
            )
          : translate(
              'A proposal of this call has one {role}. The new one becomes its applicant. {manager} stays on the team as {administrator}, and open invitations to manage it are canceled.',
              { role, manager, administrator },
            )
      }
    />
  );
};
