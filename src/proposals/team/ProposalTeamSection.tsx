import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useMemo } from 'react';

import { ProposalTeamSection as SharedTeamSection } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { TeamTableComponent } from '@/customer/team/TeamTableComponent';
import { BaseEventsList } from '@/events/BaseEventsList';
import { RoleField } from '@/user/affiliations/RoleField';
import { useUser } from '@/workspace/hooks';

import { AddCommentButton } from '../proposal/create-review/AddCommentButton';
import { FieldReviewComments } from '../proposal/create-review/FieldReviewComments';
import { Proposal, ProposalReview } from '../types';

import { TEAM_EVENT_TYPES } from './teamRules';
import { useProposalInvitation } from './useProposalInvitation';
import { useProposalTeamRules } from './useProposalTeamRules';
import { CALL_EXPERTS_QUERY_KEY } from './WaitingForContract';

interface ProposalTeamSectionProps {
  id?: string;
  title: string | null;
  scope: Proposal;
  change?(field: string, value: any): void;
  reviews?: ProposalReview[];
  onAddCommentClick?({ commentField, label }): void;
  readOnlyMode?: boolean;
}

const renderRole = (row) => <RoleField row={row} />;

/** The shared team of a proposal, with the portal's roles, invite dialog,
 * change log and review comments. */
export const ProposalTeamSection: FC<ProposalTeamSectionProps> = ({
  id,
  title,
  scope,
  change,
  reviews,
  onAddCommentClick,
  readOnlyMode,
}) => {
  const user = useUser();
  const queryClient = useQueryClient();
  const rules = useProposalTeamRules(scope);
  const { deploymentRoles, asksReason, openInviteDialog } =
    useProposalInvitation(scope);
  const eventsFilter = useMemo(
    () => ({ scope: scope.url, event_type: TEAM_EVENT_TYPES }),
    [scope.url],
  );
  // Who waits for an expert contract changes with the team.
  const refreshExperts = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: [CALL_EXPERTS_QUERY_KEY] });
  }, [queryClient]);
  return (
    <SharedTeamSection
      id={id}
      title={title}
      proposal={scope}
      rules={rules}
      readOnly={readOnlyMode}
      onMembersLoad={(members) => change?.('users', members)}
      onMembersChange={refreshExperts}
      MembersTable={TeamTableComponent}
      roles={deploymentRoles}
      showGrantReason={asksReason}
      openInviteDialog={openInviteDialog}
      renderInvitationRole={renderRole}
      canDeleteInvitations={user?.is_staff}
      mailFooter={ENV.plugins.WALDUR_CORE.COMMON_FOOTER_TEXT}
      changes={
        <BaseEventsList
          table={`permissions-log${scope.url}`}
          filter={eventsFilter}
          cardBordered={false}
          hasActionBar={false}
          fullWidth
          minHeight="auto"
        />
      }
      readOnlyActions={
        onAddCommentClick ? (
          <AddCommentButton
            review={reviews?.[0]}
            onClick={() =>
              onAddCommentClick({ commentField: 'comment_team', label: title })
            }
          />
        ) : null
      }
      comments={
        <FieldReviewComments
          reviews={reviews}
          fieldName="comment_team"
          space={0}
        />
      }
    />
  );
};
