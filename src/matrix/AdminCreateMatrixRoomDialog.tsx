import { FC, useCallback, useMemo, useState } from 'react';
import {
  EligibleCustomer,
  EligibleProject,
  matrixRoomsCreate,
  matrixRoomsEligibleCustomersList,
  matrixRoomsEligibleProjectsList,
} from 'waldur-js-client';

import { AlertItem, FormField, FormLabel } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { SubmitButton } from '@/form';
import { AsyncSelect, createLoadOptions } from '@/form/select';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';

interface AdminCreateMatrixRoomDialogProps {
  resolve: {
    refetch?(): void;
  };
}

const parseValidationError = (e: any): string => {
  if (!e || typeof e !== 'object') return null;
  // SDK with throwOnError throws the parsed JSON body directly
  if (e.project) {
    return Array.isArray(e.project) ? e.project[0] : e.project;
  }
  if (e.detail) return e.detail;
  if (e.non_field_errors) {
    return Array.isArray(e.non_field_errors)
      ? e.non_field_errors[0]
      : e.non_field_errors;
  }
  return null;
};

export const AdminCreateMatrixRoomDialog: FC<
  AdminCreateMatrixRoomDialogProps
> = ({ resolve }) => {
  const { showErrorResponse } = useNotify();
  const [customer, setCustomer] = useState<EligibleCustomer>(null);
  const [project, setProject] = useState<EligibleProject>(null);
  const [error, setError] = useState<string>(null);

  const [loadFailed, setLoadFailed] = useState(false);

  // createLoadOptions turns a failed request into an empty list, which would
  // read as "No organizations found".
  const reportFailure = useCallback(
    <Options, Response>(list: (options: Options) => Promise<Response>) =>
      (options: Options) =>
        list(options).catch((e) => {
          setLoadFailed(true);
          throw e;
        }),
    [],
  );

  const loadOrganizations = useMemo(
    () =>
      createLoadOptions(
        reportFailure(matrixRoomsEligibleCustomersList),
        'name',
      ),
    [reportFailure],
  );

  const loadProjects = useMemo(
    () =>
      createLoadOptions(
        reportFailure(matrixRoomsEligibleProjectsList),
        'name',
        {
          customer_uuid: customer?.uuid,
        },
      ),
    [reportFailure, customer],
  );

  const handleCustomerChange = useCallback((value) => {
    setCustomer(value);
    setProject(null);
    setError(null);
  }, []);

  const handleProjectChange = useCallback((value) => {
    setProject(value);
    setError(null);
  }, []);

  const { mutate: createRoom, isPending } = useManagedMutation<
    unknown,
    unknown,
    string
  >({
    mutationFn: (projectUuid) =>
      matrixRoomsCreate({ body: { project: projectUuid } }),
    successMessage: translate('Chat room creation has been initiated.'),
    refetch: resolve.refetch,
    onError: (e) => {
      const message = parseValidationError(e);
      if (message) {
        setError(message);
      } else {
        showErrorResponse(e, translate('Unable to create chat room.'));
      }
    },
  });

  const handleCreate = useCallback(() => {
    if (!project) return;
    setError(null);
    createRoom(project.uuid);
  }, [project, createRoom]);

  return (
    <ModalDialog
      title={translate('Create chat room')}
      footer={
        <>
          <CloseDialogButton />
          <SubmitButton
            submitting={isPending}
            disabled={!project}
            disabledReason={
              !project ? translate('Select a project first.') : undefined
            }
            label={translate('Create')}
            onClick={handleCreate}
          />
        </>
      }
    >
      <p className="mb-3">
        {translate(
          'Select a project to create a Matrix chat room for. All project members will be invited automatically.',
        )}
      </p>
      {error && <AlertItem type="floating" variant="error" title={error} />}
      {loadFailed ? (
        <LoadingErred
          message={translate('Unable to load projects')}
          loadData={() => setLoadFailed(false)}
        />
      ) : (
        <>
          <FormField className="mb-3">
            <FormLabel>{translate('Organization')}</FormLabel>
            <AsyncSelect
              placeholder={translate('Select organization...')}
              noOptionsMessage={() => translate('No organizations found')}
              loadOptions={loadOrganizations}
              value={customer}
              onChange={handleCustomerChange}
              getOptionValue={(option) => option.uuid}
              getOptionLabel={(option) => option.name}
              isClearable
            />
          </FormField>
          <FormField>
            <FormLabel>{translate('Project')}</FormLabel>
            <AsyncSelect
              key={customer?.uuid}
              placeholder={
                customer
                  ? translate('Select project...')
                  : translate('Select organization first')
              }
              noOptionsMessage={() =>
                translate('No projects available for a new chat room')
              }
              loadOptions={loadProjects}
              value={project}
              onChange={handleProjectChange}
              getOptionValue={(option) => option.uuid}
              getOptionLabel={(option) => option.name}
              isDisabled={!customer}
              isClearable
            />
          </FormField>
        </>
      )}
    </ModalDialog>
  );
};
