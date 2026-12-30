import { ComponentType, FC, ReactNode, useMemo } from 'react';
import { OptionProps } from 'react-select';
import { required, SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { SelectOption } from 'waldur-ui';

import {
  formatRoleLabel,
  getRoleQualifier,
  getRoleQualifiers,
} from './roleLabels';
import { TeamRole } from './roles';

export const renderRoleType = (roleType: string) =>
  ({
    customer: 'O',
    project: 'P',
    service_provider: 'SP',
    call: 'C',
    call_organizer: 'CO',
    proposal: 'PR',
    global: 'S',
  })[roleType] || '';

// Every option of one open dropdown shares the same options array, so the
// qualifiers are worked out once per list rather than once per option.
const qualifiersByOptions = new WeakMap<
  readonly unknown[],
  Map<string, string>
>();

const getOptionQualifiers = (options: readonly unknown[]) => {
  let qualifiers = qualifiersByOptions.get(options);
  if (!qualifiers) {
    qualifiers = getRoleQualifiers(options as TeamRole[]);
    qualifiersByOptions.set(options, qualifiers);
  }
  return qualifiers;
};

type RoleMark = ComponentType<{ roleName: string; className?: string }>;

const RoleOption: FC<OptionProps<TeamRole> & { Mark?: RoleMark }> = ({
  Mark,
  ...props
}) => {
  const label = props.data.description || props.data.name;
  const qualifier = getRoleQualifier(
    props.data,
    getOptionQualifiers(props.options ?? []),
  );
  return (
    <SelectOption {...props}>
      <div className="flex justify-between">
        <span>
          {label}
          {qualifier && (
            <span className="text-quaternary ms-1.5 small">{qualifier}</span>
          )}
          {Mark && <Mark roleName={props.data.name} className="ms-1.5" />}
        </span>
        <span className="self-center ms-auto">
          {renderRoleType(props.data.content_type)}
        </span>
      </div>
    </SelectOption>
  );
};

/** The role to give someone, picked from the roles on offer. */
export const RoleSelectGroup: FC<{
  options: TeamRole[];
  description?: ReactNode;
  /** A marker next to a role in the list. */
  Mark?: RoleMark;
}> = ({ options, description, Mark }) => {
  const qualifiers = getRoleQualifiers(options);
  const components = useMemo(
    () => ({
      Option: (props: OptionProps<TeamRole>) => (
        <RoleOption {...props} Mark={Mark} />
      ),
    }),
    [Mark],
  );
  return (
    <SelectGroup
      name="role"
      options={options}
      description={description}
      getOptionLabel={(role: TeamRole) => formatRoleLabel(role, qualifiers)}
      getOptionValue={({ name }) => name}
      required
      validate={required}
      components={components}
      label={translate('Role')}
    />
  );
};
