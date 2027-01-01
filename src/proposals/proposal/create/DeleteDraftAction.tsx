import { useRouter } from '@uirouter/react';
import { FC } from 'react';

import { DeleteDraftButton } from 'waldur-proposals';

// Registers the API error formatter the button's error toast uses.
import '@/store/notify';

import { useArchivedCallReason } from '@/proposals/archivedCall';
import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';

/** The shared button, back to the user's proposals once the draft is gone. */
export const DeleteDraftAction: FC<{
  proposal: { uuid: string; name: string };
}> = ({ proposal }) => {
  const archived = useArchivedCallReason();
  const router = useRouter();
  return (
    <PortalRequestPresentation>
      <DeleteDraftButton
        proposal={proposal}
        disabledReason={archived}
        onDeleted={() => router.stateService.go('proposals-all-proposals')}
      />
    </PortalRequestPresentation>
  );
};
