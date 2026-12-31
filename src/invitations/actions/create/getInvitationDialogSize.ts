import { DialogSizeType } from '@/modal/types';

import { isCivilNumberAsked } from './civilNumber';

// The invitee table needs the extra width only for the civil number column.
export const getInvitationDialogSize = (): DialogSizeType =>
  isCivilNumberAsked() ? 'xl' : 'lg';
