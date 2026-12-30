import { TeamRole } from '../roles';

/** A role on offer; an inactive one is shown but can't be picked. */
export type InviteRole = TeamRole & {
  /** Why it can't be picked. */
  tooltip?: string;
};

export interface InviteProject {
  uuid?: string;
  url?: string;
  name?: string;
}

/** The organization people are invited to, or whose projects they are. */
export interface InviteCustomer {
  uuid?: string;
  url?: string;
  projects?: InviteProject[];
  projects_count?: number;
}

export interface InviteRow {
  email: string;
  role_project: { role: InviteRole; project?: InviteProject };
  civil_number?: string;
}

export interface InviteFormData {
  rows: InviteRow[];
  extra_invitation_text: string;
}

/** The civil number column of the invited. */
export interface CivilNumberOptions {
  /** What the deployment calls it. */
  label?: string;
  required?: boolean;
}
