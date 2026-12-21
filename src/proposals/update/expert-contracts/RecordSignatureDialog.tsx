import { SignatureIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  ExpertContractRow,
  proposalExpertContractsPartialUpdate,
} from 'waldur-js-client';

import { formatISODate } from '@/core/dateUtils';
import { DateGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { notInFuture, todayISO } from './signatureDates';

interface SignatureValues {
  expert_signed_on?: string | Date | null;
  ju_signed_on?: string | Date | null;
}

/** The signature dates as the API takes them: only the two of them. */
export const signatureBody = (values: SignatureValues) => ({
  expert_signed_on: values.expert_signed_on
    ? formatISODate(values.expert_signed_on)
    : null,
  ju_signed_on: values.ju_signed_on ? formatISODate(values.ju_signed_on) : null,
});

interface RecordSignatureDialogProps {
  resolve: {
    row: ExpertContractRow;
    refetch(): void;
  };
}

/**
 * Records the expert's and the call office's signatures on the contract
 * covering one expert's round. Once both are in, what the expert was named
 * for there opens to them, and they are told.
 */
export const RecordSignatureDialog: FC<RecordSignatureDialogProps> = ({
  resolve: { row, refetch },
}) => {
  const initialValues = useMemo<SignatureValues>(
    () => ({
      expert_signed_on: row.expert_signed_on ?? undefined,
      ju_signed_on: row.ju_signed_on ?? undefined,
    }),
    [row],
  );
  const mutation = useManagedMutation<any, any, SignatureValues>({
    mutationFn: (values) =>
      proposalExpertContractsPartialUpdate({
        path: { uuid: row.contract_uuid },
        body: signatureBody(values),
      }),
    successMessage: translate('The signatures have been recorded.'),
    errorMessage: translate('Unable to record the signatures.'),
    refetch,
  });
  return (
    <Form<SignatureValues>
      initialValues={initialValues}
      onSubmit={(values) => mutation.mutateAsync(values)}
      render={({ handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Record signature')}
            subtitle={
              row.contract_round_uuid
                ? translate(
                    "The contract of {expert} for {round}. Once both signatures are recorded, the expert's waiting assignments there open to them and they are told by email.",
                    {
                      expert: row.user_full_name || row.user_email,
                      round: row.round_name,
                    },
                  )
                : translate(
                    "The contract of {expert} for the whole call: once both signatures are recorded, the expert's waiting assignments in every round open to them and they are told by email.",
                    { expert: row.user_full_name || row.user_email },
                  )
            }
            iconNode={<SignatureIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            <DateGroup
              name="expert_signed_on"
              maxDate={todayISO()}
              validate={notInFuture}
              label={translate('Signed by the expert')}
              placeholder="YYYY-MM-DD"
            />
            <DateGroup
              name="ju_signed_on"
              maxDate={todayISO()}
              validate={notInFuture}
              label={translate('Signed by the call office')}
              placeholder="YYYY-MM-DD"
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
