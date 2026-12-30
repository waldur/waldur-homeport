import { FC } from 'react';

import {
  ResourceRequestFormDialog as SharedResourceRequestFormDialog,
  ResourceRequestFormDialogProps,
} from 'waldur-proposals';

import { PortalRequestForm } from '@/proposals/PortalRequestForm';
import { PortalAnswerComponents } from '@/proposals/proposal/StepChecklistSection';

/** The shared add and edit dialog, with what the portal adds to it. */
export const ResourceRequestFormDialog: FC<ResourceRequestFormDialogProps> = (
  props,
) => (
  <PortalRequestForm>
    <PortalAnswerComponents>
      <SharedResourceRequestFormDialog {...props} />
    </PortalAnswerComponents>
  </PortalRequestForm>
);
