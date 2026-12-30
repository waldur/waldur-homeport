import { ComponentType } from 'react';

import { ResourceRequestFormDialogProps } from './ResourceRequestFormDialog';

/** What a frontend brings to changing a proposal's resource requests. */
export interface RequestChangeProps {
  /** The add and edit dialog, inside what the frontend adds to it. */
  FormDialog: ComponentType<ResourceRequestFormDialogProps>;
  /**
   * Asks before a change made for the applicant, whose proposal it is, and
   * resolves to whether to go on. Left out, nothing is asked.
   */
  confirmChange?(what: string): Promise<boolean>;
  /** Said when removing a request for the applicant. */
  changeNote?: string;
}
