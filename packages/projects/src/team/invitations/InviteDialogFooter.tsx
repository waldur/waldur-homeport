import { CaretLeftIcon } from '@phosphor-icons/react';
import { FC, useCallback } from 'react';
import { FormSpy } from 'react-final-form';
import { SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, CloseDialogButton } from 'waldur-ui';

import { InviteRow } from './inviteTypes';
import { getFlaggedRows, getVerdictLists } from './rowFeedback';

interface FormButtonsProps {
  step: 1 | 2;
  setStep: (step: 1 | 2) => void;
  submitting: boolean;
  valid: boolean;
  isCheckingDuplicates: boolean;
  /** Checks the rows; resolves to true when the message can be written. */
  onContinueClick: () => Promise<boolean>;
  actionDisabledReason?: string;
  /** Why Continue is disabled while the rows are invalid. */
  invalidReason?: string;
}

const FormButtons: FC<FormButtonsProps> = ({
  step,
  setStep,
  submitting,
  valid,
  isCheckingDuplicates,
  onContinueClick,
  actionDisabledReason,
  invalidReason,
}) => {
  const actionDisabled = Boolean(actionDisabledReason);
  const handleContinue = useCallback(async () => {
    if (!valid) return;
    if (await onContinueClick()) setStep(2);
  }, [valid, onContinueClick, setStep]);

  return step === 1 ? (
    <>
      <CloseDialogButton className="w-[150px]" />
      <BaseButton
        pending={isCheckingDuplicates}
        className="w-[150px]"
        onClick={handleContinue}
        disabled={!valid || isCheckingDuplicates || actionDisabled}
        disabledReason={
          actionDisabled
            ? actionDisabledReason
            : !valid
              ? invalidReason
              : undefined
        }
        label={translate('Continue')}
        variant="primary"
        size="lg"
      />
    </>
  ) : step === 2 ? (
    <>
      <BaseButton
        variant="tertiary"
        className="w-[150px]"
        onClick={() => setStep(1)}
        label={translate('Go back')}
        iconNode={<CaretLeftIcon weight="bold" />}
        size="lg"
      />
      <CloseDialogButton className="ms-auto w-[150px]" />
      <SubmitButton
        label={translate('Send invitation')}
        submitting={submitting}
        variant="primary"
        className="min-w-[150px]"
        disabled={!valid || actionDisabled}
        disabledReason={actionDisabled ? actionDisabledReason : undefined}
      />
    </>
  ) : null;
};

export type UseBlockedReason = (
  rows: InviteRow[],
  defaultProjectUuid?: string,
) => string | undefined;

type InviteDialogFooterProps = Omit<
  FormButtonsProps,
  'actionDisabledReason' | 'invalidReason'
> & {
  useBlockedReason: UseBlockedReason;
  defaultProjectUuid?: string;
};

const FooterForRows: FC<
  InviteDialogFooterProps & { rows: InviteRow[]; hasBlockingRows: boolean }
> = ({
  rows,
  hasBlockingRows,
  useBlockedReason,
  defaultProjectUuid,
  ...props
}) => (
  <FormButtons
    {...props}
    actionDisabledReason={useBlockedReason(rows, defaultProjectUuid)}
    invalidReason={
      hasBlockingRows
        ? translate(
            'Some rows need attention. Fix the rows marked in red to continue.',
          )
        : translate('Fix the highlighted fields to continue.')
    }
  />
);

export const InviteDialogFooter: FC<InviteDialogFooterProps> = (props) => (
  <FormSpy subscription={{ values: true }}>
    {({ values }) => (
      <FooterForRows
        {...props}
        rows={(values?.rows ?? []) as InviteRow[]}
        hasBlockingRows={getFlaggedRows(
          values?.rows,
          getVerdictLists(values),
        ).some((row) => row.blocking)}
      />
    )}
  </FormSpy>
);
