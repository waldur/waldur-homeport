import { TrashIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import { Infosystem, infosystemsPartialUpdate } from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from 'waldur-ui';

import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { INFOSYSTEM_QUERY_KEY, useCanDeleteInfosystems } from '../hooks';
import { useInfosystemDelete } from '../InfosystemActions';
import {
  InfosystemFormFields,
  InfosystemFormValues,
  toInfosystemBody,
  toInfosystemFormValues,
} from '../InfosystemFormFields';

import { useCurrentInfosystem } from './useCurrentInfosystem';

const ManageForm: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const router = useRouter();
  // Deleting takes its own permission, which a role may lack while it may
  // change the infosystem.
  const canDelete = useCanDeleteInfosystems(infosystem.customer);
  const initialValues = useMemo(
    () => toInfosystemFormValues(infosystem),
    [infosystem],
  );
  const update = useManagedMutation<unknown, unknown, InfosystemFormValues>({
    mutationFn: (values) =>
      infosystemsPartialUpdate({
        path: { uuid: infosystem.uuid },
        body: toInfosystemBody(values),
      }),
    successMessage: translate('Infosystem has been updated.'),
    errorMessage: translate('Unable to update infosystem.'),
    closeModal: false,
    invalidateQueries: [{ queryKey: [INFOSYSTEM_QUERY_KEY] }],
  });
  const remove = useInfosystemDelete(infosystem, {
    onDeleted: () => router.stateService.go('infosystems'),
  });

  return (
    <>
      <Card className="mb-4">
        <CardHeader>
          <CardTitle as="div" className="mb-0">
            {translate('Details')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Form<InfosystemFormValues>
            onSubmit={async (values) => {
              try {
                await update.mutateAsync(values);
              } catch {
                // Reported by useManagedMutation.
              }
            }}
            initialValues={initialValues}
            render={({ handleSubmit, submitting, invalid, pristine }) => (
              <form onSubmit={handleSubmit}>
                <InfosystemFormFields
                  customerUuid={infosystem.customer}
                  disabled={submitting}
                />
                <div className="mt-5">
                  <SubmitButton
                    submitting={submitting}
                    disabled={invalid || pristine}
                    label={translate('Save changes')}
                    variant="primary"
                  />
                </div>
              </form>
            )}
          />
        </CardContent>
      </Card>
      {canDelete && (
        <Card>
          <CardHeader>
            <CardTitle as="div" className="mb-0">
              {translate('Delete infosystem')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-tertiary">
              {translate(
                'Deletes the infosystem with its components and bindings. The resources themselves are not changed.',
              )}
            </p>
            <BaseButton
              variant="danger"
              label={translate('Delete')}
              iconNode={<TrashIcon weight="bold" />}
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              disabledReason={
                remove.isPending ? translate('Deleting...') : undefined
              }
            />
          </CardContent>
        </Card>
      )}
    </>
  );
};

/** The infosystem's settings, edited in place, and its deletion. */
export const InfosystemManage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <ManageForm infosystem={infosystem} /> : null;
};
