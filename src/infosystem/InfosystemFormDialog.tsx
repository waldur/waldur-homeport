import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Customer,
  InfosystemEnvironment,
  infosystemEnvironmentsCreate,
  infosystemEnvironmentsPartialUpdate,
} from 'waldur-js-client';

import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import {
  InfosystemFormFields,
  InfosystemFormValues,
  toInfosystemBody,
  toInfosystemFormValues,
} from './InfosystemFormFields';

interface OwnProps {
  resolve: {
    /** Left out on the global list: the form then asks for one. */
    customer?: Pick<Customer, 'uuid'>;
    row?: InfosystemEnvironment;
    refetch?(): void;
  };
}

export const InfosystemFormDialog: FC<OwnProps> = ({
  resolve: { customer, row, refetch },
}) => {
  const router = useRouter();
  const isEdit = Boolean(row?.uuid);
  const customerUuid = row?.customer || customer?.uuid;
  const initialValues = useMemo(() => toInfosystemFormValues(row), [row]);

  const mutation = useManagedMutation<
    InfosystemEnvironment,
    unknown,
    InfosystemFormValues
  >({
    mutationFn: (values) => {
      const body = toInfosystemBody(values);
      return (
        isEdit
          ? infosystemEnvironmentsPartialUpdate({
              path: { uuid: row.uuid },
              body,
            })
          : infosystemEnvironmentsCreate({
              body: {
                ...body,
                customer: customerUuid || values.customer?.uuid,
              },
            })
      ).then((response) => response.data);
    },
    successMessage: isEdit
      ? translate('Infosystem has been updated.')
      : translate('Infosystem has been created.'),
    errorMessage: isEdit
      ? translate('Unable to update infosystem.')
      : translate('Unable to create infosystem.'),
    refetch,
    onSuccess: (created) => {
      if (!isEdit && created?.uuid) {
        router.stateService.go('infosystem.dashboard', {
          infosystem_uuid: created.uuid,
        });
      }
    },
  });

  return (
    <Form<InfosystemFormValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit
                ? translate('Edit infosystem')
                : translate('Add infosystem')
            }
            iconNode={
              isEdit ? (
                <PencilSimpleIcon weight="bold" />
              ) : (
                <PlusCircleIcon weight="bold" />
              )
            }
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={isEdit ? translate('Save') : translate('Create')}
                  variant="primary"
                />
              </>
            }
          >
            <InfosystemFormFields
              customerUuid={customerUuid}
              disabled={submitting}
              autoFocus
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
