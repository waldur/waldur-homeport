import { EyeIcon } from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import { useFormState } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, ButtonSize } from 'waldur-ui';

import { InPlaceDialog } from './InPlaceDialog';
import { PlanDescription } from './PlanDescription';

interface PlanDescriptionButtonProps {
  planDescription?: string;
  size?: ButtonSize;
  asLink?: boolean;
}

/** Opens the plan's description, where it has one. */
export const PlanDescriptionButton = (props: PlanDescriptionButtonProps) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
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

  const button = props.asLink ? (
    <BaseButton
      ref={buttonRef}
      label={translate('View details')}
      onClick={() => setOpen(true)}
      variant="text-primary"
      className="-ms-1.5"
      size="sm"
    />
  ) : (
    <BaseButton
      ref={buttonRef}
      label={translate('View details')}
      onClick={() => setOpen(true)}
      iconNode={<EyeIcon weight="bold" />}
      variant="tertiary"
      size={props.size ?? 'lg'}
    />
  );

  return (
    <>
      {button}
      <InPlaceDialog
        open={open}
        onHide={() => setOpen(false)}
        buttonRef={buttonRef}
      >
        <PlanDescription description={planDescription} />
      </InPlaceDialog>
    </>
  );
};
