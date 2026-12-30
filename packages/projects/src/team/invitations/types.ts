import { ReactNode } from 'react';
import { Invitation } from 'waldur-js-client';

export interface InvitationItemProps {
  invitation: Pick<Invitation, 'uuid' | 'email' | 'state'>;
  refetch(): void;
  /** Whether the viewer manages the scope's invitations; the item is disabled
   * with the reason otherwise. */
  canManage: boolean;
  /** Given, the action is confirmed first and the dialog says this below the
   * question, e.g. that the change is made for the applicant. */
  confirmationNote?: ReactNode;
}
