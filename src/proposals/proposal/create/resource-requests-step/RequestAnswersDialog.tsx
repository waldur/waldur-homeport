import { FC } from 'react';

import {
  RequestAnswersDialog as SharedRequestAnswersDialog,
  RequestAnswersDialogProps,
} from 'waldur-proposals';

import { PortalAnswerComponents } from '@/proposals/proposal/StepChecklistSection';

/** The shared dialog, with the portal's rich text answer. */
export const RequestAnswersDialog: FC<RequestAnswersDialogProps> = (props) => (
  <PortalAnswerComponents>
    <SharedRequestAnswersDialog {...props} />
  </PortalAnswerComponents>
);
