import { ComponentProps, FC } from 'react';

import { AwardResponseActions as SharedAwardResponseActions } from 'waldur-proposals';

import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';
import { useUser } from '@/workspace/hooks';

import { actsForApplicant } from '../team/teamRules';

/** The shared answer to an award, for the portal's user. */
export const AwardResponseActions: FC<
  Omit<ComponentProps<typeof SharedAwardResponseActions>, 'canAnswer'>
> = (props) => {
  const user = useUser();
  return (
    <PortalRequestPresentation>
      <SharedAwardResponseActions
        {...props}
        canAnswer={actsForApplicant(user, props.proposal)}
      />
    </PortalRequestPresentation>
  );
};
