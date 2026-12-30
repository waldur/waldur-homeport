import { FC } from 'react';
import { Invitation } from 'waldur-js-client';

import { InvitationDetails } from 'waldur-projects';

import { ENV } from '@/core/config';

/** The shared invitation details, with the deployment's mail footer. */
export const InvitationExpandableRow: FC<{ row: Invitation }> = ({ row }) => (
  <InvitationDetails
    invitation={row}
    mailFooter={ENV.plugins.WALDUR_CORE.COMMON_FOOTER_TEXT}
  />
);
