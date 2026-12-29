import { useFormState } from 'react-final-form';
import { FieldError } from 'waldur-form';
import { WarningTip } from 'waldur-ui';

import { PriceTooltip } from './PriceTooltip';

/** `inline`: right after a title or the tabs, instead of at the far end. */
export const WarningTooltip = ({
  inline,
  vatExcluded,
}: {
  inline?: boolean;
  vatExcluded?: boolean;
}) => {
  const { submitErrors } = useFormState({
    subscription: { submitErrors: true },
  });

  return (
    <>
      {submitErrors && 'plan_entries' in submitErrors && (
        <WarningTip
          label={<FieldError error={submitErrors.plan_entries} />}
          size={18}
          className="ms-1.5 mb-1"
          tooltipProps={{ autoWidth: true }}
        />
      )}
      <div className={inline ? 'flex self-center' : 'ms-auto text-quaternary'}>
        <PriceTooltip
          vatExcluded={vatExcluded}
          size={inline ? 16 : 20}
          muted={inline}
        />
      </div>
    </>
  );
};
