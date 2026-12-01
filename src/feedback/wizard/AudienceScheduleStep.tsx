import { FC } from 'react';

import { WizardModal, WizardStepProps } from 'waldur-wizard';

import { required } from '@/core/validators';
import { BooleanGroup, DateTimeGroup, FormGroup, NumberGroup } from '@/form';
import { translate } from '@/i18n';

import { AudiencePreview } from '../audience/AudiencePreview';
import { AudienceRulesField } from '../audience/AudienceRulesField';

import { getDisabledReason, positive, validateEndsAt } from './validation';

export const AudienceScheduleStep: FC<WizardStepProps> = (props) => {
  return (
    <WizardModal
      {...props}
      submitTooltip={
        props.invalid ? getDisabledReason(props.errors) : undefined
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
        <DateTimeGroup
          name="starts_at"
          label={translate('Starts at')}
          required
          validate={required}
        />
        <DateTimeGroup
          name="ends_at"
          label={translate('Ends at')}
          required
          validate={validateEndsAt}
        />
      </div>
      <AudienceRulesField
        description={translate(
          'A user who matches any rule is asked. A rule matches when all of its conditions do.',
        )}
      />
      <FormGroup group label={translate('Audience preview')}>
        <AudiencePreview />
      </FormGroup>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
        <NumberGroup
          name="max_prompts"
          required
          validate={positive}
          label={translate('Max prompts')}
          description={translate('How many times a user is prompted at most.')}
          min={1}
        />
        <NumberGroup
          name="snooze_days"
          required
          validate={positive}
          label={translate('Snooze days')}
          description={translate(
            'Days the prompt stays hidden after it is shown or postponed.',
          )}
          min={1}
        />
      </div>
      <BooleanGroup
        name="is_active"
        label={translate('Active')}
        hideLabel
        spaceless
      />
    </WizardModal>
  );
};
