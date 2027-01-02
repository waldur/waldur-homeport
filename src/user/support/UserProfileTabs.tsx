import { Fragment, ReactNode, useCallback, useMemo } from 'react';
import { User } from 'waldur-js-client';

import { type EditableProfileField, getProfileField } from 'waldur-form';
import { Badge, PropertyItem, Tooltip } from 'waldur-ui';

import { ENV } from '@/core/config';
import { composeValidators, email, required } from '@/core/validators';
import { StaffOnlyIndicator } from '@/customer/details/StaffOnlyIndicator';
import { isFeatureVisible } from '@/features/connect';
import { UserFeatures } from '@/FeaturesEnums';
import {
  BooleanEditField,
  EditFieldProvider,
  StringEditField,
  TextEditField,
} from '@/form/editFields';
import { TabbedSection } from '@/form/TabbedSection';
import { translate } from '@/i18n';
import { KeyValueButton } from '@/marketplace/resources/KeyValueButton';
import { useModal } from '@/modal/actions';
import { propVal } from '@/property/propertyFields';
import { formatUserStatus } from '@/user/support/utils';
import { useUser } from '@/workspace/hooks';

import { formatAssuranceUri } from './aai-constants';
import { ChangeEmailButton } from './ChangeEmailButton';
import { getProtectedFieldProps } from './getProtectedFieldProps';
import { isProfileAttributeEnabled } from './profileAttributes';
import { useProfileFieldWarnings } from './useProfileFieldWarnings';
import { UserEditAvatarFormItem } from './UserEditAvatarFormItem';
import { useUpdateUser } from './useUpdateUser';

const isRequired = (field: string) => {
  return (
    (ENV.plugins.WALDUR_CORE.USER_MANDATORY_FIELDS || []).includes(field) ||
    (ENV.plugins.WALDUR_CORE.MANDATORY_USER_ATTRIBUTES || []).includes(field)
  );
};

interface TabStats {
  total: number;
  missingMandatory: number;
  missingMandatoryFields: string[];
}

const hasValue = (value: unknown): boolean => {
  if (value === null || value === undefined || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
};

// A single profile field: the same descriptor drives both the rendered field
// and the tab counter/badge, so the count can never drift from what is shown.
interface ProfileField {
  // Attribute name; used for the mandatory check via isRequired().
  name: string;
  // Human label; used in the "missing required fields" tooltip.
  label: string;
  // Whether the field is shown (profile attribute / feature / value gating).
  enabled: boolean;
  // Current value; used to detect missing mandatory fields.
  value?: unknown;
  // Set false for rows that render but should not be counted (e.g. avatar).
  countable?: boolean;
  // The JSX rendered for this field.
  node: ReactNode;
}

interface FieldBuilderContext {
  user: User;
  currentUser: User;
  disabled: boolean;
  disabledReason?: string;
  isSelf: boolean;
}

const computeStats = (fields: ProfileField[]): TabStats => {
  const enabled = fields.filter((f) => f.enabled);
  const missing = enabled.filter(
    (f) => isRequired(f.name) && !hasValue(f.value),
  );
  return {
    total: enabled.filter((f) => f.countable !== false).length,
    missingMandatory: missing.length,
    missingMandatoryFields: missing.map((f) => f.label),
  };
};

// A tab missing required fields shows a red count, styled as the shared tab
// count, with a tooltip naming them; otherwise it takes the shared tab count.
const MissingBadge = ({ stats }: { stats: TabStats }) =>
  stats.missingMandatory > 0 ? (
    <Tooltip
      label={translate('Missing required fields: {fields}', {
        fields: stats.missingMandatoryFields.join(', '),
      })}
    >
      <Badge
        data-testid="tab-badge-danger"
        variant="danger"
        shape="pill"
        tone="outline"
        className="ms-1.5 -my-[2px] text-danger"
      >
        {stats.missingMandatory}
      </Badge>
    </Tooltip>
  ) : null;

const tabCount = (stats: TabStats) =>
  stats.missingMandatory > 0 ? undefined : stats.total;

const FieldList = ({
  fields,
  emptyMessage,
}: {
  fields: ProfileField[];
  emptyMessage?: string;
}) => {
  const visible = fields.filter((f) => f.enabled);
  if (visible.length === 0 && emptyMessage) {
    return (
      <div className="text-quaternary text-center py-5">{emptyMessage}</div>
    );
  }
  return (
    <>
      {visible.map((f) => (
        <Fragment key={f.name}>{f.node}</Fragment>
      ))}
    </>
  );
};

// Shown whatever the operator enabled.
const ALWAYS_SHOWN: EditableProfileField[] = [
  'first_name',
  'last_name',
  'phone_number',
  'organization',
  'job_title',
];

/** A row for a field the user fills in, as waldur-form defines it. */
const buildEditableField = (
  { user, disabled, isSelf }: FieldBuilderContext,
  name: EditableProfileField,
): ProfileField => {
  const { EditField, label, description, inputProps, renderValue } =
    getProfileField(name, isSelf);
  const protectedProps = getProtectedFieldProps(
    user,
    name,
    isRequired(name),
    user[name],
  );
  return {
    name,
    label,
    enabled: ALWAYS_SHOWN.includes(name) || isProfileAttributeEnabled(name),
    value: user[name],
    node: (
      <EditField
        name={name}
        label={label}
        required={isRequired(name)}
        disabled={disabled || protectedProps.isProtected}
        description={description}
        {...inputProps}
        {...protectedProps}
        renderValue={protectedProps.renderValue || renderValue}
      />
    ),
  };
};

const buildBasicFields = (ctx: FieldBuilderContext): ProfileField[] => {
  const { user, currentUser, disabled, disabledReason, isSelf } = ctx;
  const emailProps = getProtectedFieldProps(
    user,
    'email',
    isRequired('email'),
    user.email,
  );

  return [
    {
      name: 'image',
      label: translate('Avatar'),
      enabled: true,
      countable: false,
      node: (
        <UserEditAvatarFormItem
          user={user}
          disabled={disabled}
          disabledReason={disabledReason}
        />
      ),
    },
    buildEditableField(ctx, 'first_name'),
    buildEditableField(ctx, 'last_name'),
    buildEditableField(ctx, 'native_name'),
    {
      name: 'email',
      label: translate('Email'),
      enabled: true,
      value: user.email,
      // Staff set another user's email directly. Users change their own
      // through a link sent to the new address.
      node:
        currentUser.is_staff && !isSelf && !emailProps.isProtected ? (
          <StringEditField
            name="email"
            label={translate('Email')}
            required={isRequired('email')}
            validate={
              isRequired('email') ? composeValidators(required, email) : email
            }
            disabled={disabled}
            description={translate(
              "Provide an email address for the user's notifications",
            )}
            {...emailProps}
          />
        ) : (
          <PropertyItem
            label={translate('Email')}
            value={
              emailProps.renderValue
                ? emailProps.renderValue(user.email)
                : user.email
            }
            required={isRequired('email')}
            description={
              isSelf
                ? translate('Provide an email address for notifications')
                : translate(
                    "Provide an email address for the user's notifications",
                  )
            }
            actions={
              !emailProps.isProtected ? (
                <ChangeEmailButton user={user} disabled={disabled} />
              ) : null
            }
          />
        ),
    },
    buildEditableField(ctx, 'phone_number'),
  ];
};

const buildPersonalFields = (ctx: FieldBuilderContext): ProfileField[] => [
  buildEditableField(ctx, 'personal_title'),
  buildEditableField(ctx, 'gender'),
  buildEditableField(ctx, 'birth_date'),
  buildEditableField(ctx, 'place_of_birth'),
];

const buildGeographicFields = (ctx: FieldBuilderContext): ProfileField[] => [
  buildEditableField(ctx, 'country_of_residence'),
  buildEditableField(ctx, 'nationality'),
  buildEditableField(ctx, 'nationalities'),
];

const buildOrganizationFields = (ctx: FieldBuilderContext): ProfileField[] => {
  const { user, disabled } = ctx;
  return [
    buildEditableField(ctx, 'organization'),
    buildEditableField(ctx, 'organization_country'),
    buildEditableField(ctx, 'organization_type'),
    buildEditableField(ctx, 'organization_registry_code'),
    buildEditableField(ctx, 'organization_vat_code'),
    buildEditableField(ctx, 'organization_address'),
    buildEditableField(ctx, 'job_title'),
    {
      name: 'affiliations',
      label: translate('Affiliations'),
      enabled: Array.isArray(user.affiliations) && user.affiliations.length > 0,
      value: user.affiliations,
      node: (
        <PropertyItem
          label={translate('Affiliations')}
          value={propVal.list(user.affiliations)}
          disabled={disabled}
        />
      ),
    },
  ];
};

const buildSystemFields = ({
  user,
  currentUser,
  disabled,
}: FieldBuilderContext): ProfileField[] => {
  const isVisibleStaffOrSupport =
    currentUser?.is_staff || currentUser?.is_support;
  const hasEdupersonAssurance =
    isProfileAttributeEnabled('eduperson_assurance') &&
    Array.isArray(user.eduperson_assurance) &&
    user.eduperson_assurance.length > 0;
  const hasSlug = isFeatureVisible(UserFeatures.show_slug);

  return [
    {
      name: 'username',
      label: translate('Username'),
      enabled: true,
      value: user.username,
      node: (
        <PropertyItem
          label={translate('Username')}
          value={user.username}
          disabled={disabled}
        />
      ),
    },
    {
      name: 'eduperson_assurance',
      label: translate('Assurance levels'),
      enabled: hasEdupersonAssurance,
      value: user.eduperson_assurance,
      node: (
        <PropertyItem
          label={translate('Assurance levels')}
          value={
            <span className="flex flex-wrap gap-1.5">
              {(Array.isArray(user.eduperson_assurance)
                ? user.eduperson_assurance
                : []
              ).map((uri) => (
                <Badge key={uri} variant="info" tone="outline">
                  {formatAssuranceUri(uri)}
                </Badge>
              ))}
            </span>
          }
          disabled={disabled}
        />
      ),
    },
    {
      name: 'date_joined',
      label: translate('Date joined'),
      enabled: true,
      value: user.date_joined,
      node: (
        <PropertyItem
          label={translate('Date joined')}
          value={propVal.date(user.date_joined, { precision: 'datetime' })}
          disabled={disabled}
          description={translate('The date the user has joined')}
        />
      ),
    },
    {
      name: 'user_type',
      label: translate('User type'),
      enabled: Boolean(isVisibleStaffOrSupport),
      node: (
        <PropertyItem
          label={translate('User type')}
          value={formatUserStatus(user)}
          disabled={disabled}
        />
      ),
    },
    {
      name: 'civil_number',
      label: translate('ID code'),
      enabled: Boolean(user.civil_number),
      value: user.civil_number,
      node: (
        <PropertyItem
          label={translate('ID code')}
          value={user.civil_number}
          disabled={disabled}
        />
      ),
    },
    {
      name: 'uid_number',
      label: translate('POSIX UID'),
      enabled:
        isProfileAttributeEnabled('uid_number') && user.uid_number != null,
      value: user.uid_number,
      node: (
        <PropertyItem
          label={translate('POSIX UID')}
          value={user.uid_number}
          disabled={disabled}
          description={translate(
            'POSIX UID supplied by the identity provider; used by offerings whose UID source is the user attribute.',
          )}
        />
      ),
    },
    {
      name: 'primary_gid',
      label: translate('POSIX primary GID'),
      enabled:
        isProfileAttributeEnabled('primary_gid') && user.primary_gid != null,
      value: user.primary_gid,
      node: (
        <PropertyItem
          label={translate('POSIX primary GID')}
          value={user.primary_gid}
          disabled={disabled}
          description={translate(
            'POSIX primary GID supplied by the identity provider; used by offerings whose primary GID source is the user attribute.',
          )}
        />
      ),
    },
    {
      name: 'slug',
      label: translate('Shortname'),
      enabled: hasSlug,
      value: user.slug,
      node: (
        <StringEditField
          name="slug"
          label={translate('Shortname')}
          disabled={disabled || !currentUser.is_staff}
          isStaffOnly
        />
      ),
    },
  ];
};

const buildStaffFields = ({
  user,
  currentUser,
  disabled,
  isSelf,
}: FieldBuilderContext): ProfileField[] => {
  const isStaffUser = currentUser?.is_staff;
  const claims = Object.entries(user.details ?? {});

  return [
    {
      // Raw claims the identity provider asserted, for the claims listed in
      // its extra fields. Auto-provisioning rules match on these to grant
      // roles, so this answers "why did (or didn't) a rule fire for this
      // user". Read-only: the backend refuses to write it, and a claim is the
      // provider's assertion, not ours. Staff and support only — the API omits
      // the field entirely for anyone else, hence the empty-safe access above.
      name: 'details',
      label: translate('Identity provider claims'),
      enabled: claims.length > 0,
      value: user.details,
      node: (
        <PropertyItem
          label={translate('Identity provider claims')}
          value={
            <KeyValueButton
              items={user.details}
              title={translate('Identity provider claims')}
            />
          }
          disabled={disabled}
        />
      ),
    },
    {
      name: 'description',
      label: translate('Notes'),
      enabled: true,
      value: user.description,
      node: (
        <TextEditField
          name="description"
          label={translate('Notes')}
          required={isRequired('description')}
          disabled={disabled}
          description={translate('Internal notes about this user account')}
          maxLength={500}
          isStaffOnly
        />
      ),
    },
    {
      name: 'notifications_enabled',
      label: translate('Notifications'),
      enabled: true,
      value: user.notifications_enabled,
      node: (
        <BooleanEditField
          name="notifications_enabled"
          label={translate('Notifications')}
          disabled={disabled || !isStaffUser}
          description={
            isSelf
              ? translate('Enable or disable notifications for your account')
              : translate('Enable or disable notifications for this user')
          }
          isStaffOnly
        />
      ),
    },
  ];
};

type TabKey =
  'basic' | 'personal' | 'geographic' | 'organization' | 'system' | 'staff';

interface UserProfileTabsProps {
  user: User;
  disabled?: boolean;
  disabledReason?: string;
  /** Rendered in the panel header's toolbar, beside the title. */
  actions?: ReactNode;
}

const useProfileTabFields = (
  ctx: FieldBuilderContext,
): Record<TabKey, ProfileField[]> => {
  const { user, currentUser, disabled, disabledReason, isSelf } = ctx;
  return useMemo(
    () => ({
      basic: buildBasicFields(ctx),
      personal: buildPersonalFields(ctx),
      geographic: buildGeographicFields(ctx),
      organization: buildOrganizationFields(ctx),
      system: buildSystemFields(ctx),
      staff: buildStaffFields(ctx),
    }),
    // ctx is rebuilt from these primitives on every render; depend on them.
    [user, currentUser, disabled, disabledReason, isSelf],
  );
};

export const UserProfileTabs = ({
  user,
  disabled = false,
  disabledReason,
  actions,
}: UserProfileTabsProps) => {
  const currentUser = useUser();
  const { confirm } = useModal();
  const isSelf = currentUser.uuid === user.uuid;
  const isVisibleStaffOrSupport =
    currentUser?.is_staff || currentUser?.is_support;

  const tabFields = useProfileTabFields({
    user,
    currentUser,
    disabled,
    disabledReason,
    isSelf,
  });

  const hasPersonalFields = tabFields.personal.some((f) => f.enabled);
  const hasGeographicFields = tabFields.geographic.some((f) => f.enabled);

  const { callback: baseCallback } = useUpdateUser(user);
  const { data: fieldWarnings } = useProfileFieldWarnings();

  const handleUpdate = useCallback(
    async (values) => {
      // Find which field was updated by checking keys
      const updatedKeys = Object.keys(values);
      if (updatedKeys.length > 0) {
        const resolveName = updatedKeys[0];
        const newValue = values[resolveName];
        const isEmpty =
          newValue === '' ||
          newValue === null ||
          newValue === undefined ||
          (Array.isArray(newValue) && newValue.length === 0);

        if (isEmpty && fieldWarnings) {
          const offerings = fieldWarnings[resolveName];
          if (offerings?.length) {
            const offeringNames = offerings
              .map((o) => o.offering_name)
              .join(', ');
            try {
              await confirm(
                translate('Field required by offerings'),
                translate(
                  'This field is required by: {offerings}. Without it, service providers will not be able to see your user account.',
                  {
                    offerings: offeringNames,
                  },
                ),
                {
                  positiveButton: translate('Clear anyway'),
                  positiveButtonVariant: 'warning',
                  negativeButton: translate('Cancel'),
                },
              );
            } catch {
              return;
            }
          }
        }
      }

      await baseCallback(values);
    },
    [baseCallback, fieldWarnings, confirm],
  );

  const stats = Object.fromEntries(
    Object.entries(tabFields).map(([key, fields]) => [
      key,
      computeStats(fields),
    ]),
  ) as Record<keyof typeof tabFields, TabStats>;

  return (
    <EditFieldProvider scope={user} callback={handleUpdate}>
      <TabbedSection
        title={
          isSelf
            ? translate('Personal information')
            : translate('Profile settings')
        }
        actions={actions}
        hideActions={disabled}
      >
        <TabbedSection.Tab
          id="basic"
          count={tabCount(stats.basic)}
          title={
            <>
              {translate('Basic info')}
              <MissingBadge stats={stats.basic} />
            </>
          }
        >
          <FieldList fields={tabFields.basic} />
        </TabbedSection.Tab>
        {hasPersonalFields && (
          <TabbedSection.Tab
            id="personal"
            count={tabCount(stats.personal)}
            title={
              <>
                {translate('Personal')}
                <MissingBadge stats={stats.personal} />
              </>
            }
          >
            <FieldList
              fields={tabFields.personal}
              emptyMessage={translate(
                'No personal identity fields are enabled.',
              )}
            />
          </TabbedSection.Tab>
        )}
        {hasGeographicFields && (
          <TabbedSection.Tab
            id="geographic"
            count={tabCount(stats.geographic)}
            title={
              <>
                {translate('Geographic')}
                <MissingBadge stats={stats.geographic} />
              </>
            }
          >
            <FieldList
              fields={tabFields.geographic}
              emptyMessage={translate('No geographic fields are enabled.')}
            />
          </TabbedSection.Tab>
        )}
        <TabbedSection.Tab
          id="organization"
          count={tabCount(stats.organization)}
          title={
            <>
              {translate('Affiliation')}
              <MissingBadge stats={stats.organization} />
            </>
          }
        >
          <FieldList fields={tabFields.organization} />
        </TabbedSection.Tab>
        <TabbedSection.Tab
          id="system"
          count={tabCount(stats.system)}
          title={
            <>
              {translate('System')}
              <MissingBadge stats={stats.system} />
            </>
          }
        >
          <FieldList fields={tabFields.system} />
        </TabbedSection.Tab>
        {isVisibleStaffOrSupport && (
          <TabbedSection.Tab
            id="staff"
            count={tabCount(stats.staff)}
            title={
              <>
                <StaffOnlyIndicator className="me-1" inControl />
                {translate('Internal')}
                <MissingBadge stats={stats.staff} />
              </>
            }
          >
            <FieldList fields={tabFields.staff} />
          </TabbedSection.Tab>
        )}
      </TabbedSection>
    </EditFieldProvider>
  );
};
