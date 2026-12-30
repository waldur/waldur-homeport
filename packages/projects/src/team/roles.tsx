import { FC, ReactNode } from 'react';
import { Badge, BadgeVariant } from 'waldur-ui';

/** What a team list shows of a role: the deployment's roles, as
 * /api/roles/ lists them. */
export interface TeamRole {
  uuid?: string;
  name: string;
  description?: string | null;
  content_type?: string;
  /** The built-in role a custom one, or an organization's copy, is based on. */
  template_name?: string | null;
  is_active?: boolean;
  is_system_role?: boolean;
  /** The organization a copy belongs to. */
  customer_name?: string | null;
}

const ROLE_COLORS: Record<string, BadgeVariant> = {
  'CALL.MANAGER': 'orange',
  'CALL.REVIEWER': 'blue',
  'CUSTOMER.CALL_ORGANIZER': 'purple',
  'CUSTOMER.MANAGER': 'purple',
  'CUSTOMER.OWNER': 'purple',
  'CUSTOMER.READER': 'teal',
  'CUSTOMER.SUPPORT': 'orange',
  'OFFERING.MANAGER': 'moss',
  'PROJECT.ADMIN': 'purple',
  'PROJECT.MANAGER': 'moss',
  'PROJECT.MEMBER': 'teal',
  'PROPOSAL.ADMIN': 'purple',
  'PROPOSAL.MANAGER': 'moss',
  'PROPOSAL.MEMBER': 'blue',
  'ROUND.REVIEWER': 'blue',
  Reviewer: 'blue',
};

// Used for a custom role (or an organization's clone) that is not one of the
// built-in roles above and has no built-in template.
const SCOPE_COLORS: Record<string, BadgeVariant> = {
  proposal: 'blue',
};

export const getRoleColor = (
  roleName: string,
  role: TeamRole | undefined,
): BadgeVariant =>
  ROLE_COLORS[roleName] ||
  (role?.template_name && ROLE_COLORS[role.template_name]) ||
  (role && SCOPE_COLORS[role.content_type]) ||
  'neutral';

/** A role held, by the name people know it by. */
export const RoleBadge: FC<{
  roleName: string;
  /** The role itself; without it (deleted, or not the viewer's to see) the
   * badge shows its bare name. */
  role?: TeamRole;
  /** In place of the name. */
  children?: ReactNode;
}> = ({ roleName, role, children }) => (
  <Badge variant={getRoleColor(roleName, role)} shape="pill" tone="outline">
    {children ?? (role?.description || roleName)}
  </Badge>
);
