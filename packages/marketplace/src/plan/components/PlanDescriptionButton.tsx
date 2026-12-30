import { EyeIcon } from '@phosphor-icons/react';
import { useFormState } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, ButtonSize, useModal } from 'waldur-ui';

import { PlanDescription } from './PlanDescription';

interface PlanDescriptionButtonProps {
  planDescription?: string;
  size?: ButtonSize;
  asLink?: boolean;
}

/** Opens the plan's description, where it has one. */
export const PlanDescriptionButton = (props: PlanDescriptionButtonProps) => {
  const { openDialog } = useModal();
  const formState = useFormState<{ plan?: { description?: string } }>({
    subscription: { values: true },
  });

  let planDescription = '';
  if (formState?.values?.plan?.description) {
    planDescription = formState.values.plan.description.trim();
  }
  if (props.planDescription) {
    planDescription = props.planDescription.trim();
  }
  if (!planDescription) {
    return null;
  }

  const handleClick = () =>
    openDialog(PlanDescription, {
      resolve: { plan_description: planDescription },
      size: 'lg',
    });

  if (props.asLink) {
    return (
      <BaseButton
        label={translate('View details')}
        onClick={handleClick}
        variant="text-primary"
        className="-ms-1.5"
        size="sm"
      />
    );
  }

  return (
    <BaseButton
      label={translate('View details')}
      onClick={handleClick}
      iconNode={<EyeIcon weight="bold" />}
      variant="tertiary"
      size={props.size ?? 'lg'}
    />
  );
};
