import { FC, useState } from 'react';
import { User } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { DASH_ESCAPE_CODE } from '@/table/constants';

import { formatRoleGrant, groupRoleGrants } from './utils';

/** Grants shown before the rest fold behind "+N more". */
export const ROLE_GRANTS_LIMIT = 4;

interface RoleGrantsFieldProps {
  row: User;
  /** Only these scope types; all of them when left out. */
  scopeTypes?: string[];
}

/**
 * A user's roles as "Role · scope name", grouped by scope type. The role is
 * part of the text, so a column can be scanned for it without hovering.
 */
export const RoleGrantsField: FC<RoleGrantsFieldProps> = ({
  row,
  scopeTypes,
}) => {
  const [expanded, setExpanded] = useState(false);
  const groups = groupRoleGrants(row.permissions, scopeTypes);
  if (!groups.length) {
    return <>{DASH_ESCAPE_CODE}</>;
  }
  const withLabel = !scopeTypes || scopeTypes.length > 1;
  const total = groups.reduce((sum, group) => sum + group.grants.length, 0);
  let budget = expanded ? total : ROLE_GRANTS_LIMIT;
  const hidden = total - budget;

  return (
    <div className="flex flex-col gap-1">
      {groups.map((group) => {
        if (budget <= 0) return null;
        const shown = group.grants.slice(0, budget);
        budget -= shown.length;
        return (
          <div key={group.scopeType} data-testid="role-grant-group">
            {withLabel && (
              <div className="text-xs text-tertiary">{group.label}</div>
            )}
            {shown.map((grant, index) => (
              <div key={`${grant.scope_uuid}-${grant.role_name}-${index}`}>
                {formatRoleGrant(grant)}
              </div>
            ))}
          </div>
        );
      })}
      {total > ROLE_GRANTS_LIMIT && (
        <BaseButton
          variant="text-primary"
          size="sm"
          className="self-start"
          onClick={(event) => {
            event?.stopPropagation?.();
            setExpanded(!expanded);
          }}
          label={
            expanded
              ? translate('Show less')
              : translate('+{count} more', { count: hidden })
          }
        />
      )}
    </div>
  );
};
