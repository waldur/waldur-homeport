import { AtIcon, UserPlusIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { TeamRole } from 'waldur-projects';
import { lazyComponent } from 'waldur-shell';
import { ActionsMenu } from 'waldur-table';
import { ButtonVariant, MenuActionItem, useModal } from 'waldur-ui';

const AddMemberDialog = lazyComponent(() =>
  import('./AddMemberDialog').then((module) => ({
    default: module.AddMemberDialog,
  })),
);

export interface InviteToProposal {
  /** The names of the roles the viewer may invite to. */
  roles: string[];
  refetch(): void;
}

export interface AddProposalMemberMenuProps {
  proposal: Pick<Proposal, 'uuid'>;
  /** The names of the roles the viewer may grant (`useProposalTeamRules`). */
  roles: string[];
  canInvite: boolean;
  /** Opens the frontend's `InviteDialog`. */
  openInviteDialog(invite: InviteToProposal): void;
  /** The deployment's roles, to pick the offered ones from. */
  deploymentRoles: TeamRole[];
  /** Asks why a role is granted. */
  asksReason?: boolean;
  refetchUsers(): void;
  refetchInvitations(): void;
  /** The button's look; the primary one unless adding is an exception. */
  variant?: ButtonVariant;
  /** Asked before adding or inviting; nothing opens unless it resolves to
   * true. */
  beforeOpen?(): Promise<boolean>;
}

/** Adds someone to a proposal's team, or invites them by email. */
export const AddProposalMemberMenu: FC<AddProposalMemberMenuProps> = ({
  proposal,
  roles,
  canInvite,
  openInviteDialog,
  deploymentRoles,
  asksReason,
  refetchUsers,
  refetchInvitations,
  variant,
  beforeOpen,
}) => {
  const { openDialog } = useModal();
  const invite = () => openInviteDialog({ roles, refetch: refetchInvitations });
  const add = () =>
    openDialog(AddMemberDialog, {
      scope: proposal,
      roleTypes: ['proposal'],
      roles,
      deploymentRoles,
      asksReason,
      refetch: refetchUsers,
      // The member picker only finds users the viewer can already see, so it
      // points to the invitation. Already confirmed on the way in.
      onInviteByMail: canInvite ? invite : undefined,
    });
  const confirmed = (open: () => void) => async () => {
    if (!beforeOpen || (await beforeOpen())) open();
  };
  return (
    <ActionsMenu side="bottom" toggle="add" variant={variant} align="start">
      {canInvite ? (
        <MenuActionItem
          label={translate('Invite by mail')}
          iconNode={<AtIcon weight="bold" />}
          action={confirmed(invite)}
        />
      ) : null}
      <MenuActionItem
        label={translate('Member')}
        iconNode={<UserPlusIcon weight="bold" />}
        action={confirmed(add)}
      />
    </ActionsMenu>
  );
};
