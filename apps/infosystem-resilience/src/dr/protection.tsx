import { FC } from 'react';
import { Field } from 'react-final-form';
import { FieldError } from 'waldur-form';
import { formatRelative, translate } from 'waldur-i18n-runtime';
import type { DrPolicy, DrService } from 'waldur-js-client';
import {
  AlertItem,
  DurationInput,
  DurationUnitOption,
  FormField,
  FormLabel,
  FormText,
} from 'waldur-ui';

import { Link } from '../links';
import { formatRole } from '../session';

// Shared with the micro-apps (waldur-infosystem).
export {
  formatObjective,
  ProtectionStatusBadge,
} from 'waldur-infosystem/src/dr/status';

const getUnits = (): DurationUnitOption[] => [
  { unit: 's', label: translate('seconds') },
  { unit: 'm', label: translate('minutes') },
  { unit: 'h', label: translate('hours') },
  { unit: 'd', label: translate('days') },
];

/**
 * A duration entered as a number and a unit, saved as the API takes it
 * ("4h"). Empty means none. The API's refusal is shown on the field.
 */
export const DurationField: FC<{
  name: string;
  label: string;
  description?: string;
}> = ({ name, label, description }) => (
  <Field<string> name={name}>
    {({ input, meta }) => {
      const error =
        (!meta.dirtySinceLastSubmit && meta.submitError) ||
        (meta.touched && meta.error);
      return (
        <FormField controlId={`duration-${name}`} className="mb-4">
          <FormLabel>{label}</FormLabel>
          <DurationInput
            units={getUnits()}
            unitLabel={translate('Unit of {field}', { field: label })}
            value={input.value}
            onChange={input.onChange}
            onBlur={() => input.onBlur()}
            invalid={Boolean(error)}
          />
          {description && <FormText>{description}</FormText>}
          {error && <FieldError error={error} />}
        </FormField>
      );
    }}
  </Field>
);

/**
 * The accounts that run the infosystem's DR operations, from its team, and
 * when each last reported. Without one nothing is backed up: the backend
 * refuses, so the Team tab is pointed at.
 */
export const DrServicesSummary: FC<{
  policy: DrPolicy;
  infosystemUuid: string;
  canManageTeam: boolean;
  className?: string;
}> = ({ policy, infosystemUuid, canManageTeam, className = 'mt-4' }) => {
  const services: DrService[] = policy.dr_services || [];
  if (!services.length) {
    return (
      <AlertItem
        variant="warning"
        className={className}
        type="floating"
        data-testid="dr-no-service"
        title={translate(
          'No DR service is in the infosystem team, so the agent cannot take a backup.',
        )}
        body={
          canManageTeam ? (
            <Link
              state="infosystem.manage"
              params={{ infosystem_uuid: infosystemUuid, tab: 'team' }}
            >
              {translate('Add a DR service')}
            </Link>
          ) : (
            translate('Ask a manager of the infosystem to add one.')
          )
        }
      />
    );
  }
  return (
    <ul
      className="mb-0 flex list-none flex-col gap-1 ps-0"
      data-testid="dr-services"
    >
      {services.map((service) => (
        <li
          key={service.uuid}
          className="flex flex-wrap items-baseline gap-x-2"
        >
          <span className="font-medium text-primary">{service.name}</span>
          <span className="text-sm text-tertiary">
            {formatRole(service.role)}
          </span>
          <span className="text-sm text-tertiary">
            {service.last_seen
              ? translate('last seen {when}', {
                  when: formatRelative(service.last_seen),
                })
              : translate('not seen yet')}
          </span>
        </li>
      ))}
    </ul>
  );
};
