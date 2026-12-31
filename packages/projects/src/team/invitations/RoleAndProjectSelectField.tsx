import { FC, useCallback, useMemo } from 'react';
import { Field, FieldRenderProps } from 'react-final-form';
import { composeValidators, required } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Select } from 'waldur-ui';

import { getRoleQualifier, getRoleQualifiers } from '../roleLabels';

import { InviteCustomer, InviteProject, InviteRole } from './inviteTypes';

interface RoleAndProjectSelectFieldProps {
  name: string;
  roles: InviteRole[];
  customer?: InviteCustomer;
  currentProject?: InviteProject;
  placeholder?: string;
  disabled?: boolean;
  /** Accessible names of the two selects; rows of a list should say which
   * row they belong to. */
  roleLabel?: string;
  projectLabel?: string;
}
interface RoleAndProjectSelectProps
  extends
    Omit<RoleAndProjectSelectFieldProps, 'name'>,
    FieldRenderProps<any, HTMLElement> {}

const RoleAndProjectSelect: FC<RoleAndProjectSelectProps> = (props) => {
  const {
    roles,
    customer,
    currentProject,
    placeholder,
    disabled,
    roleLabel = translate('Role'),
    projectLabel = translate('Project'),
    input,
    meta,
  } = props;

  const selectedRole: InviteRole = input.value?.role ?? null;
  const selectedProject: InviteProject = input.value?.project ?? null;

  const qualifiers = useMemo(() => getRoleQualifiers(roles), [roles]);
  const hasProject = Boolean(customer?.projects_count || currentProject);

  const isRoleDisabled = useCallback(
    (role: InviteRole) =>
      !role.is_active || (role.content_type === 'project' && !hasProject),
    [hasProject],
  );

  // The reason a role is unavailable is part of its label, so it is shown in
  // the menu and announced by screen readers rather than hidden in a tooltip.
  const getDisabledReason = useCallback(
    (role: InviteRole) =>
      isRoleDisabled(role)
        ? role.tooltip ||
          (hasProject ? undefined : translate('There are no projects.'))
        : undefined,
    [isRoleDisabled, hasProject],
  );

  const getRoleTitle = useCallback(
    (role: InviteRole) => {
      const title = role.description || role.name;
      const qualifier = getRoleQualifier(role, qualifiers);
      return qualifier ? `${title} (${qualifier})` : title;
    },
    [qualifiers],
  );

  const getRoleLabel = useCallback(
    (role: InviteRole) => {
      const reason = getDisabledReason(role);
      return reason ? `${getRoleTitle(role)}. ${reason}` : getRoleTitle(role);
    },
    [getRoleTitle, getDisabledReason],
  );

  const formatRoleLabel = useCallback(
    (role: InviteRole, { context }: { context: 'menu' | 'value' }) => {
      const reason = context === 'menu' && getDisabledReason(role);
      return (
        <>
          {getRoleTitle(role)}
          {reason && <div className="text-xs text-quinary">{reason}</div>}
        </>
      );
    },
    [getRoleTitle, getDisabledReason],
  );

  const onRoleChange = (role: InviteRole) => {
    if (role.content_type !== 'project') {
      input.onChange({ role, project: null });
      return;
    }
    input.onChange({
      role,
      project: currentProject || selectedProject || customer?.projects?.[0],
    });
  };

  const showProjects =
    selectedRole?.content_type === 'project' && !currentProject;

  // The field error belongs to whichever select is still empty.
  const roleMeta = selectedRole ? undefined : meta;
  const projectMeta = selectedRole ? meta : undefined;

  return (
    <div className="flex flex-col gap-1.5" data-testid="role-project-select">
      <Select
        aria-label={roleLabel}
        placeholder={placeholder}
        options={roles}
        value={selectedRole}
        onChange={onRoleChange}
        getOptionValue={(role: InviteRole) => role.uuid}
        getOptionLabel={getRoleLabel}
        formatOptionLabel={formatRoleLabel}
        isOptionDisabled={isRoleDisabled}
        noOptionsMessage={() => translate('No roles available.')}
        onBlur={() => input.onBlur()}
        // react-select blurs after every pick on touch devices; keep focus
        // so Tab moves on from the picked select on every device.
        blurInputOnSelect={false}
        isDisabled={disabled}
        meta={roleMeta}
      />
      {showProjects && (
        <Select
          aria-label={projectLabel}
          placeholder={translate('Search for project')}
          options={customer?.projects || []}
          value={selectedProject}
          onChange={(project: InviteProject) =>
            input.onChange({ role: selectedRole, project })
          }
          getOptionValue={(project: InviteProject) => project.uuid}
          getOptionLabel={(project: InviteProject) => project.name}
          noOptionsMessage={() => translate('No projects found.')}
          onBlur={() => input.onBlur()}
          blurInputOnSelect={false}
          isDisabled={disabled}
          meta={projectMeta}
        />
      )}
    </div>
  );
};

// A project-level role is incomplete without the project it applies to.
const projectRequired = (value) =>
  value?.role?.content_type === 'project' && !value.project
    ? translate('Select a project.')
    : undefined;

const validate = composeValidators(required, projectRequired);

/** The role someone is invited to, with the project it is in. */
export const RoleAndProjectSelectField: FC<RoleAndProjectSelectFieldProps> = ({
  name,
  ...props
}) => (
  <Field
    name={name}
    validate={validate}
    render={(fieldProps) => (
      <RoleAndProjectSelect
        {...fieldProps}
        {...props}
        placeholder={translate('Select...')}
      />
    )}
  />
);
