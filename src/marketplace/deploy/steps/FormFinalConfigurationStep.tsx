import { useMemo } from 'react';

import { StepCard } from 'waldur-ui';

import { ENV } from '@/core/config';
import { required } from '@/core/validators';
import { DateGroup, TextGroup } from '@/form';
import { translate } from '@/i18n';

import { useOrderFormData } from '../selectors';
import { FormStepProps } from '../types';

import { ResourceNameGroup } from './ResourceNameGroup';
import { TerminationDateField } from './TerminationDateField';
import {
  isOrderStartDateRequired,
  useOrderStartDateBounds,
} from './useOrderStartDateBounds';

export const FormFinalConfigurationStep = (props: FormStepProps) => {
  const { project } = useOrderFormData();

  const hasPrepaidComponents = useMemo(
    () => props.offering?.components?.some((c) => c.is_prepaid),
    [props.offering],
  );

  const isStartDateEnabled = ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE;

  // When prepaid is active and start date is enabled, the start date
  // is embedded in the PrepaidDurationSelector instead.
  const startDateEmbeddedInPrepaid = hasPrepaidComponents && isStartDateEnabled;

  const isStartDateRequired = isOrderStartDateRequired(props.offering);

  const dateFieldProps = useOrderStartDateBounds(project, isStartDateRequired);

  return (
    <StepCard
      title={translate('Final configuration')}
      id={props.id}
      disabled={props.disabled}
      disabledReason={props.disabledReason}
    >
      <ResourceNameGroup
        nameValidate={props.params?.nameValidate}
        nameLabel={props.params?.nameLabel}
        offering={props.offering}
        project={project}
        formatSuggestedName={props.params?.formatSuggestedName}
      />
      <TextGroup
        name="attributes.description"
        maxLength={1000}
        label={translate('Description')}
      />
      <div className="mb-5.5 border-b border-b-secondary" />
      {isStartDateEnabled && !startDateEmbeddedInPrepaid && (
        <DateGroup
          name="start_date"
          label={translate('Start date')}
          description={
            isStartDateRequired
              ? translate(
                  'The date when the resource provisioning will be initiated. This offering requires a start date.',
                )
              : translate(
                  'The date when the resource provisioning will be initiated. If not set, the order is processed immediately after approval.',
                )
          }
          required={isStartDateRequired}
          validate={isStartDateRequired ? required : undefined}
          {...dateFieldProps}
        />
      )}
      {!hasPrepaidComponents && (
        <TerminationDateField offering={props.offering} />
      )}
    </StepCard>
  );
};
