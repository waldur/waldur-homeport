import { Customer, Project, User } from '@/workspace/types';

import { GenericInvitationContext } from '../types';

export interface InvitationContext extends GenericInvitationContext {
  user: User;
  /**
   * Org/project context. Optional — scoped callers (resource invites) omit
   * this and supply `scope` + `rolesOverride` instead.
   */
  customer?: Customer;
  project?: Project;
  refetch?(): void;
  enableBulkUpload?: boolean;
}

export type GroupInvitationType = 'private' | 'public';
