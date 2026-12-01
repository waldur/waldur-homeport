import arrayMutators from 'final-form-arrays';
import { FC, useMemo } from 'react';
import {
  FeedbackCollector,
  feedbackCollectorsCreate,
  FeedbackCollectorRequest,
  feedbackCollectorsUpdate,
} from 'waldur-js-client';

import { type ProgressStep } from 'waldur-ui';
import { Wizard, WizardModal, WizardStepProps } from 'waldur-wizard';

import { required } from '@/core/validators';
import {
  BooleanGroup,
  DateTimeGroup,
  FormGroup,
  MarkdownGroup,
  NumberGroup,
  StringGroup,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { AudiencePreview } from '../audience/AudiencePreview';
import { AudienceRulesField } from '../audience/AudienceRulesField';
import {
  fromAudienceRules,
  getArrayError,
  RuleRow,
  toAudienceRules,
} from '../audience/rules';

interface CollectorValues extends Omit<
  FeedbackCollector,
  'uuid' | 'audience_rules'
> {
  audience_rules: RuleRow[];
}

// The server refuses a name of only spaces as blank.
const requiredText = (value: unknown) =>
  required(typeof value === 'string' ? value.trim() : value);

const steps: ProgressStep[] = [
  { key: 'details', label: translate('Details'), completed: false },
  { key: 'audience', label: translate('Audience'), completed: false },
  {
    key: 'settings',
    label: translate('Settings & schedule'),
    completed: false,
  },
];

const fillRequired = (props: WizardStepProps) =>
  props.invalid ? translate('Fill in the required fields.') : undefined;

const DetailsStep: FC<WizardStepProps> = (props) => (
  <WizardModal {...props} submitTooltip={fillRequired(props)}>
    <StringGroup
      name="name"
      label={translate('Name')}
      required
      validate={requiredText}
    />
    <TextGroup
      name="description"
      label={translate('Description')}
      description={translate('For staff and support only.')}
    />
    <MarkdownGroup
      name="intro"
      label={translate('Intro')}
      description={translate(
        'Shown at the top of the feedback form, such as what you are testing.',
      )}
    />
  </WizardModal>
);

const AudienceStep: FC<WizardStepProps> = (props) => (
  <WizardModal
    {...props}
    submitTooltip={getArrayError(props.errors?.audience_rules)}
  >
    <AudienceRulesField
      description={translate(
        'A user who matches any rule can send feedback. A rule matches when all of its conditions do.',
      )}
    />
    <FormGroup group label={translate('Audience preview')} spaceless>
      <AudiencePreview />
    </FormGroup>
  </WizardModal>
);

const endsAfterStart = (value, values) =>
  value &&
  values?.starts_at &&
  new Date(value).getTime() <= new Date(values.starts_at).getTime()
    ? translate('End must be after start.')
    : undefined;

const SettingsStep: FC<WizardStepProps> = (props) => (
  <WizardModal {...props} submitTooltip={fillRequired(props)}>
    <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
      <DateTimeGroup
        name="starts_at"
        label={translate('Starts at')}
        description={translate('Leave empty to start now.')}
      />
      <DateTimeGroup
        name="ends_at"
        label={translate('Ends at')}
        description={translate('Leave empty to keep it open.')}
        validate={endsAfterStart}
      />
    </div>
    <NumberGroup
      name="priority"
      label={translate('Priority')}
      description={translate(
        'When several collectors match a user, the highest priority wins; on a tie, the newest.',
      )}
    />
    <BooleanGroup
      name="allow_screenshots"
      label={translate('Allow screenshots')}
      hideLabel
    />
    <BooleanGroup
      name="show_launcher"
      label={translate('Show the floating feedback button')}
      description={translate(
        'The menu entry in the user menu is always there.',
      )}
      hideLabel
    />
    <BooleanGroup
      name="is_active"
      label={translate('Active')}
      hideLabel
      spaceless
    />
  </WizardModal>
);

const wizardForms = [DetailsStep, AudienceStep, SettingsStep];

const mutators = { ...arrayMutators };

export const FeedbackCollectorWizard: FC<{
  resolve: { collector?: FeedbackCollector; refetch };
}> = ({ resolve }) => {
  const collector = resolve.collector;
  const isEdit = Boolean(collector?.uuid);

  const initialValues = useMemo<Partial<CollectorValues>>(
    () =>
      collector
        ? {
            ...collector,
            audience_rules: fromAudienceRules(collector.audience_rules),
          }
        : {
            is_active: true,
            allow_screenshots: true,
            show_launcher: false,
            priority: 0,
            audience_rules: [{ conditions: [{}] }],
          },
    [collector],
  );

  const mutation = useManagedMutation<any, any, CollectorValues>({
    mutationFn: (values) => {
      const body: FeedbackCollectorRequest = {
        ...values,
        intro: values.intro ?? '',
        audience_rules: toAudienceRules(values.audience_rules),
      };
      return isEdit
        ? feedbackCollectorsUpdate({ path: { uuid: collector.uuid }, body })
        : feedbackCollectorsCreate({ body });
    },
    successMessage: isEdit
      ? translate('Collector has been updated.')
      : translate('Collector has been created.'),
    errorMessage: isEdit
      ? translate('Unable to update collector.')
      : translate('Unable to create collector.'),
    refetch: resolve.refetch,
  });

  return (
    <Wizard<CollectorValues>
      title={
        isEdit
          ? translate('Edit feedback collector')
          : translate('Create feedback collector')
      }
      steps={steps}
      wizardForms={wizardForms}
      onSubmit={(values) => mutation.mutateAsync(values)}
      initialValues={initialValues}
      mutators={mutators}
      submitLabel={isEdit ? translate('Save') : translate('Create')}
    />
  );
};
