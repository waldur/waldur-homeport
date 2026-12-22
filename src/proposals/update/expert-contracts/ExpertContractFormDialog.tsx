import { FileTextIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  ExpertContract,
  proposalExpertContractsCreate,
  proposalExpertContractsPartialUpdate,
} from 'waldur-js-client';

import { formatISODate } from '@/core/dateUtils';
import { required } from '@/core/validators';
import { usersAutocomplete } from '@/customer/team/utils';
import {
  AsyncSelectGroup,
  DateGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { UserListOptionInline } from '@/project/team/UserListOptionInline';
import { Call } from '@/proposals/types';

import { notInFuture, todayISO } from './signatureDates';

/** The round select's value for a contract covering every round. */
export const WHOLE_CALL = 'whole-call';

interface ExpertOption {
  uuid: string;
  full_name?: string;
  username?: string;
  email?: string;
}

export interface ExpertContractFormValues {
  user: ExpertOption;
  round: string;
  expert_signed_on?: string | Date | null;
  ju_signed_on?: string | Date | null;
  reference?: string;
  notes?: string;
}

/** The rounds a contract can cover: the whole call, then each round. */
export const getContractRoundOptions = (call: Pick<Call, 'rounds'>) => [
  { value: WHOLE_CALL, label: translate('Whole call') },
  ...[...(call.rounds ?? [])]
    .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)))
    .map((round) => ({ value: round.uuid, label: round.name })),
];

/** The fields a contract's form saves, as the API takes them. */
export const expertContractBody = (values: ExpertContractFormValues) => ({
  round: values.round && values.round !== WHOLE_CALL ? values.round : null,
  expert_signed_on: values.expert_signed_on
    ? formatISODate(values.expert_signed_on)
    : null,
  ju_signed_on: values.ju_signed_on ? formatISODate(values.ju_signed_on) : null,
  reference: values.reference?.trim() ?? '',
  notes: values.notes ?? '',
});

const getOptionLabel = (option: ExpertOption) =>
  option.email
    ? `${option.full_name || option.username} (${option.email})`
    : option.full_name || option.username;

interface ExpertContractFormDialogProps {
  resolve: {
    call: Call;
    contract?: ExpertContract;
    /** A new contract's expert and round, picked where it was asked for. */
    initial?: { user: ExpertOption; round?: string | null };
    refetch(): void;
  };
}

/**
 * Records an expert's contract for a round of the call, or for the whole
 * call, and each party's signature. While the call requires contracts, what
 * the expert was named for there opens to them once both have signed.
 */
export const ExpertContractFormDialog: FC<ExpertContractFormDialogProps> = ({
  resolve: { call, contract, initial, refetch },
}) => {
  const isEdit = Boolean(contract);
  const roundOptions = useMemo(() => getContractRoundOptions(call), [call]);

  const initialValues = useMemo<Partial<ExpertContractFormValues>>(
    () =>
      contract
        ? {
            user: {
              uuid: contract.user,
              full_name: contract.user_full_name,
              email: contract.user_email,
            },
            round: contract.round ?? WHOLE_CALL,
            expert_signed_on: contract.expert_signed_on ?? undefined,
            ju_signed_on: contract.ju_signed_on ?? undefined,
            reference: contract.reference ?? '',
            notes: contract.notes ?? '',
          }
        : initial
          ? { user: initial.user, round: initial.round ?? WHOLE_CALL }
          : { round: WHOLE_CALL },
    [contract, initial],
  );

  const mutation = useManagedMutation<any, any, ExpertContractFormValues>({
    mutationFn: (values) =>
      contract
        ? proposalExpertContractsPartialUpdate({
            path: { uuid: contract.uuid },
            body: expertContractBody(values),
          })
        : proposalExpertContractsCreate({
            body: {
              call: call.uuid,
              user: values.user.uuid,
              ...expertContractBody(values),
            },
          }),
    successMessage: isEdit
      ? translate('The contract has been updated.')
      : translate('The contract has been recorded.'),
    errorMessage: isEdit
      ? translate('Unable to update the contract.')
      : translate('Unable to record the contract.'),
    refetch,
  });

  return (
    <Form<ExpertContractFormValues>
      initialValues={initialValues}
      onSubmit={(values) => mutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit
                ? translate('Edit expert contract')
                : translate('Add expert contract')
            }
            subtitle={translate(
              'While the call requires contracts, what an expert was named for on a round opens to them once their contract for that round, or for the whole call, is signed by both parties.',
            )}
            iconNode={<FileTextIcon weight="bold" />}
            iconColor={isEdit ? 'warning' : 'success'}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={isEdit ? translate('Update') : translate('Add')}
                  variant="primary"
                />
              </>
            }
          >
            <AsyncSelectGroup
              name="user"
              label={translate('Expert')}
              required
              validate={required}
              placeholder={translate('Search and select user...')}
              loadOptions={usersAutocomplete}
              getOptionValue={(option: ExpertOption) => option.uuid}
              getOptionLabel={getOptionLabel}
              components={{ Option: UserListOptionInline }}
              disabled={isEdit}
              description={
                isEdit
                  ? translate(
                      'A contract stays with its expert. Delete it and add another for someone else.',
                    )
                  : undefined
              }
            />
            <SelectGroup
              name="round"
              label={translate('Covers')}
              description={
                isEdit
                  ? translate(
                      'A contract keeps what it covers. Delete it and add another for a different round.',
                    )
                  : translate('One round of the call, or every round of it.')
              }
              required
              validate={required}
              options={roundOptions}
              simpleValue
              isClearable={false}
              isDisabled={isEdit}
            />
            <DateGroup
              name="expert_signed_on"
              maxDate={todayISO()}
              validate={notInFuture}
              label={translate('Signed by the expert')}
              description={translate(
                'When the expert signed. Leave empty while they have not.',
              )}
              placeholder="YYYY-MM-DD"
            />
            <DateGroup
              name="ju_signed_on"
              maxDate={todayISO()}
              validate={notInFuture}
              label={translate('Signed by the call office')}
              description={translate(
                'When the call office signed. The contract is signed once both dates are recorded.',
              )}
              placeholder="YYYY-MM-DD"
            />
            <StringGroup
              name="reference"
              label={translate('Reference')}
              placeholder={translate('For example, EHPC-2026-123')}
              maxLength={255}
            />
            <TextGroup
              name="notes"
              label={translate('Notes')}
              rows={2}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
