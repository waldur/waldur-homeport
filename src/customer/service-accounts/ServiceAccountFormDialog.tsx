import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  CustomerServiceAccount,
  marketplaceCustomerServiceAccountsCreate,
  marketplaceCustomerServiceAccountsPartialUpdate,
  marketplaceProjectServiceAccountsCreate,
  marketplaceProjectServiceAccountsPartialUpdate,
  ProjectServiceAccount,
} from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { required, email } from '@/core/validators';
import { SubmitButton, StringGroup, EmailGroup, TextGroup } from '@/form';
import { clearToBlank } from '@/form/utils';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useNotify } from '@/store/notify';

import { ServiceAccountsProps } from './type';

interface OwnProps {
  resolve: ServiceAccountsProps & {
    refetch(): void;
    row?: CustomerServiceAccount | ProjectServiceAccount;
  };
}

interface ServiceAccountFormData {
  preferred_identifier?: string;
  username?: string;
  email: string;
  description: string;
}

const ServiceAccountShowInfoDialog = lazyComponent(() =>
  import('./ServiceAccountShowInfoDialog').then((module) => ({
    default: module.ServiceAccountShowInfoDialog,
  })),
);

export const ServiceAccountFormDialog: FC<OwnProps> = ({
  resolve: { row, context, scope, refetch },
}) => {
  const { showErrorResponse, showSuccess } = useNotify();
  const { openDialog, closeDialog } = useModal();

  const isEdit = useMemo(() => !!row?.uuid, [row]);

  const initialValues = useMemo(
    () => row || ({} as ServiceAccountFormData),
    [row],
  );

  const save = async (formData: ServiceAccountFormData) => {
    try {
      let response;
      if (isEdit) {
        if (context === 'customer') {
          response = await marketplaceCustomerServiceAccountsPartialUpdate({
            path: { uuid: row.uuid },
            body: {
              email: formData.email,
              description: formData.description,
            },
          });
        } else {
          response = await marketplaceProjectServiceAccountsPartialUpdate({
            path: { uuid: row.uuid },
            body: {
              email: formData.email,
              description: formData.description,
            },
          });
        }
        closeDialog();
      } else {
        if (context === 'customer') {
          response = await marketplaceCustomerServiceAccountsCreate({
            body: {
              ...formData,
              customer: scope.uuid,
            },
          });
        } else {
          response = await marketplaceProjectServiceAccountsCreate({
            body: {
              ...formData,
              project: scope.uuid,
            },
          });
        }
        closeDialog();
        // Open a dialog to show the API key
        openDialog(ServiceAccountShowInfoDialog, {
          resolve: {
            username: response.data.username,
            token: response.data.token,
            expiresAt: response.data.expires_at,
          },
        });
      }

      showSuccess(
        isEdit
          ? translate('Service account has been updated.')
          : translate('Service account has been created.'),
      );
      if (refetch) refetch();
    } catch (e) {
      showErrorResponse(
        e,
        isEdit
          ? translate('Unable to edit service account.')
          : translate('Unable to create service account.'),
      );
    }
  };

  return (
    <Form<ServiceAccountFormData>
      onSubmit={save}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit
                ? translate('Edit service account')
                : translate('Create service account')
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
                  label={isEdit ? translate('Save') : translate('Create')}
                  disabled={invalid}
                  variant="primary"
                />
              </>
            }
          >
            <div>
              <StringGroup
                name={isEdit ? 'username' : 'preferred_identifier'}
                label={
                  isEdit
                    ? translate('Username')
                    : translate('Preferred identifier')
                }
                placeholder={translate('e.g. backup')}
                autoFocus
                disabled={submitting || isEdit}
                validate={isEdit ? undefined : required}
                required={!isEdit}
                description={
                  isEdit
                    ? translate('Username of the service account.')
                    : translate(
                        'Suggest an identifier to include into the generated username of the service account.',
                      )
                }
              />

              <EmailGroup
                name="email"
                label={translate('Notification email')}
                placeholder={translate('e.g. serviceaccount@example.com')}
                validate={email}
                parse={clearToBlank}
                description={translate(
                  'Email for receiving notifications about events connected with the service account.',
                )}
                disabled={submitting}
              />

              <TextGroup
                name="description"
                label={translate('Description')}
                placeholder={translate('e.g. Used for automated backups')}
                parse={clearToBlank}
                disabled={submitting}
              />
            </div>
          </ModalDialog>
        </form>
      )}
    />
  );
};
