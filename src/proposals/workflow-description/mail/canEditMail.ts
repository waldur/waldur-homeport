import { canUpdateCall } from '@/proposals/utils';
import { useUser } from '@/workspace/hooks';

import { useCallForMail } from './queries';

/** Whether the user may change a call's mails: its rules and wording. */
export const canEditMailOf = (user, call): boolean =>
  Boolean(call && call.state !== 'archived' && canUpdateCall(user, call));

export const useCanEditMail = (callUuid: string) => {
  const user = useUser();
  const { data: call } = useCallForMail(callUuid);
  return canEditMailOf(user, call);
};
