import { DateTime } from 'luxon';
import { useFormState } from 'react-final-form';
import {
  BooleanGroup,
  DateGroup,
  NumberGroup,
  required,
  SelectGroup,
  StringGroup,
  TextGroup,
} from 'waldur-form';
import { formatJsxTemplate, translate } from 'waldur-i18n-runtime';

import {
  coreSetting,
  isFeatureOn,
  PROJECT_FEATURES,
  ProjectCustomer,
  useProjectCreateOptions,
} from '../config';
import { OECD_FOS_2007_CODES } from '../OECD_FOS_2007_CODES';
import { projectKindOptions } from '../projectKind';
import {
  composeValidators,
  endAfterStart,
  startBeforeEnd,
  validateMaxLength,
} from '../validators';

export const SlugGroup = ({ customer }: { customer?: ProjectCustomer }) => {
  const { isStaff } = useProjectCreateOptions();
  if (!isStaff) {
    return null;
  }
  const template = customer?.project_slug_template;
  return (
    <StringGroup
      name="slug"
      placeholder={template || translate('Auto-generated')}
      label={translate('Project slug')}
      description={
        template
          ? translate(
              'If left empty, a slug in the format of "{template}" will be generated automatically.',
              { template },
            )
          : translate(
              'If left empty, the slug will be generated from the project name.',
            )
      }
    />
  );
};

export const DescriptionGroup = () => {
  const { config } = useProjectCreateOptions();
  return isFeatureOn(config, PROJECT_FEATURES.showDescription) ? (
    <TextGroup
      name="description"
      placeholder={translate('Enter a description...')}
      validate={validateMaxLength(4096)}
      label={translate('Project description')}
    />
  ) : null;
};

export const IndustryGroup = () => {
  const { config } = useProjectCreateOptions();
  return isFeatureOn(config, PROJECT_FEATURES.showIndustry) ? (
    <BooleanGroup
      name="is_industry"
      label={translate('Please mark if project is aimed at industrial use')}
    />
  ) : null;
};

export const OecdCodeGroup = () => {
  const { config } = useProjectCreateOptions();
  const isCodeRequired = Boolean(
    coreSetting(config, 'OECD_FOS_2007_CODE_MANDATORY'),
  );
  return isFeatureOn(config, PROJECT_FEATURES.oecdCode) ? (
    <SelectGroup
      name="oecd_fos_2007_code"
      options={OECD_FOS_2007_CODES}
      getOptionValue={(option) => option.value}
      getOptionLabel={(option) => `${option.value}. ${option.label}`}
      isClearable={true}
      validate={isCodeRequired ? required : undefined}
      label={translate('OECD FoS code')}
      help={translate('Choose a science code identifying project activities.')}
      required={isCodeRequired}
    />
  ) : null;
};

export const KindGroup = () => {
  const { config } = useProjectCreateOptions();
  if (
    !coreSetting(config, 'ENABLE_PROJECT_KIND_COURSE') ||
    !isFeatureOn(config, PROJECT_FEATURES.showKind)
  ) {
    return null;
  }
  return (
    <SelectGroup
      name="kind"
      options={Object.values(
        projectKindOptions(
          isFeatureOn(config, PROJECT_FEATURES.experimentalUi),
        ),
      )}
      validate={required}
      simpleValue
      label={translate('Project kind')}
      required
    />
  );
};

export const StartDateGroup = () => {
  const { config } = useProjectCreateOptions();
  const { values } = useFormState({ subscription: { values: true } });
  const mandatory = isFeatureOn(config, PROJECT_FEATURES.mandatoryStartDate);
  return isFeatureOn(config, PROJECT_FEATURES.showStartDate) || mandatory ? (
    <DateGroup
      name="start_date"
      minDate={DateTime.now().toISO()}
      maxDate={values?.end_date || undefined}
      validate={
        mandatory ? composeValidators(required, startBeforeEnd) : startBeforeEnd
      }
      label={translate('Start date')}
      help={translate(
        'Once start date is reached, invitations and orders are processed.',
      )}
      required={mandatory}
    />
  ) : null;
};

export const EndDateGroup = () => {
  const { config } = useProjectCreateOptions();
  const { values } = useFormState({ subscription: { values: true } });
  const tomorrow = DateTime.now().plus({ days: 1 }).toISODate();
  const startDate = values?.start_date;
  const mandatory = Boolean(coreSetting(config, 'PROJECT_END_DATE_MANDATORY'));
  return isFeatureOn(config, PROJECT_FEATURES.showEndDate) || mandatory ? (
    <DateGroup
      name="end_date"
      minDate={startDate && startDate > tomorrow ? startDate : tomorrow}
      validate={
        mandatory ? composeValidators(required, endAfterStart) : endAfterStart
      }
      label={translate('End date')}
      help={translate(
        "The project's resources are scheduled for termination on this date plus the grace period, if one is configured. Offerings that disable the grace period terminate them on this date.",
      )}
      required={mandatory}
    />
  ) : null;
};

export const CreditGroup = ({ customer }: { customer?: ProjectCustomer }) => {
  const { config, formatMoney = String } = useProjectCreateOptions();
  if (
    !isFeatureOn(config, PROJECT_FEATURES.showCredit) ||
    !customer?.customer_unallocated_credit
  ) {
    return null;
  }
  return (
    <NumberGroup
      name="project_credit"
      label={translate('Allocate credit to the project (optional)')}
      placeholder={formatMoney(0)}
      description={translate(
        'Credits available for this organization: {customer_credit}',
        { customer_credit: formatMoney(customer.customer_unallocated_credit) },
        formatJsxTemplate,
      )}
    />
  );
};

export const ImageGroup = () => {
  const { config, renderImageField } = useProjectCreateOptions();
  return renderImageField && isFeatureOn(config, PROJECT_FEATURES.showImage)
    ? renderImageField()
    : null;
};
