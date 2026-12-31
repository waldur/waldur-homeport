import { useRouter } from '@uirouter/react';
import { FC } from 'react';
import { NestedRound, Offering, PublicCall } from 'waldur-js-client';

import { CreateProposalDialog } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { usesCallVocabulary } from '@/proposals/presentation';
import { ExistingAccessNotice } from '@/proposals/proposal/create/ExistingAccessNotice';
import { Call } from '@/proposals/types';
// Registers the portal's API error formatter, which the shared dialog's
// error toasts use.
import '@/store/notify';
import { UsersService } from '@/user/UsersService';

interface AddProposalDialogProps {
  resolve: {
    round: NestedRound;
    call: Call | PublicCall;
    /** When set, the offering is attached to the new proposal as a resource request. */
    offering?: Offering;
  };
}

/**
 * The shared Create proposal dialog, with what only the portal knows: its
 * configuration and wording, and the proposal page the new one opens on.
 */
export const AddProposalDialog: FC<AddProposalDialogProps> = ({
  resolve: { round, call, offering },
}) => {
  const router = useRouter();
  return (
    <CreateProposalDialog
      resolve={{
        round,
        call,
        offering,
        config: ENV,
        callVocabulary: usesCallVocabulary(),
        notice: offering ? (
          <ExistingAccessNotice offeringUuid={offering.uuid} />
        ) : null,
        onCreated: (proposalUuid) => {
          // The author's new role comes with the user.
          UsersService.refreshCurrentUser();
          router.stateService.go('proposals.manage-proposal', {
            proposal_uuid: proposalUuid,
          });
        },
      }}
    />
  );
};
