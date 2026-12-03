import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import classNames from 'classnames';
import { FC, useEffect, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Infosystem,
  InfosystemEnvironmentSummary,
  infosystemsPartialUpdate,
} from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  IBreadcrumbItem,
  PropertyItem,
  PropertyList,
  useBreadcrumbs,
} from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import { getErrorStatus, goToNotFound } from '@/error/utils';
import { StringGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { useTitle } from '@/navigation/title';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

import { InfosystemBreadcrumbPopover } from '../breadcrumbs';
import {
  EnvironmentKindBadge,
  SYSTEM_QUERY_KEY,
  useSystem,
} from '../environments';
import { useCanCreateInfosystems, useCanManageInfosystems } from '../hooks';
import { InfosystemStateBadge } from '../InfosystemsTable';

import { AddEnvironmentDialog } from './AddEnvironmentDialog';

interface EditValues {
  name: string;
  description?: string;
  external_ref?: string;
}

const EditSystemDialog: FC<{ resolve: { infosystem: Infosystem } }> = ({
  resolve: { infosystem },
}) => {
  const mutation = useManagedMutation<unknown, unknown, EditValues>({
    mutationFn: (values) =>
      infosystemsPartialUpdate({
        path: { uuid: infosystem.uuid },
        body: {
          name: values.name,
          description: values.description || '',
          external_ref: values.external_ref || '',
        },
      }),
    successMessage: translate('Infosystem has been updated.'),
    errorMessage: translate('Unable to update infosystem.'),
    invalidateQueries: [{ queryKey: [SYSTEM_QUERY_KEY, infosystem.uuid] }],
  });
  return (
    <Form<EditValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={{
        name: infosystem.name,
        description: infosystem.description,
        external_ref: infosystem.external_ref,
      }}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Edit infosystem')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Save')}
                />
              </>
            }
          >
            <StringGroup
              name="name"
              label={translate('Name')}
              required
              validate={required}
            />
            <TextGroup name="description" label={translate('Description')} />
            <StringGroup
              name="external_ref"
              label={translate('External reference')}
              description={translate(
                'Identifier of the system in an external register.',
              )}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

const EnvironmentsCard: FC<{ infosystem: Infosystem; canAdd: boolean }> = ({
  infosystem,
  canAdd,
}) => {
  const { openDialog } = useModal();
  const columns = useMemo<Column<InfosystemEnvironmentSummary>[]>(
    () => [
      {
        title: translate('Environment'),
        render: ({ row }) => <EnvironmentKindBadge kind={row.kind} />,
      },
      {
        title: translate('Name'),
        render: ({ row }) => (
          <Link
            state="infosystem.dashboard"
            params={{ infosystem_uuid: row.uuid }}
            label={row.name}
          />
        ),
      },
      {
        title: translate('Project'),
        render: ({ row }) =>
          row.project_name || translate('Whole organization'),
      },
      {
        title: translate('State'),
        render: ({ row }) => <InfosystemStateBadge state={row.state} />,
      },
      {
        title: translate('Components'),
        render: ({ row }) => row.components_count,
      },
    ],
    [],
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{translate('Environments')}</CardTitle>
        {canAdd && (
          <CardToolbar>
            <BaseButton
              variant="primary"
              label={translate('Add environment')}
              iconNode={<PlusCircleIcon weight="bold" />}
              onClick={() =>
                openDialog(AddEnvironmentDialog, {
                  resolve: { infosystem },
                  size: 'lg',
                })
              }
            />
          </CardToolbar>
        )}
      </CardHeader>
      <CardContent>
        <SimpleTable<InfosystemEnvironmentSummary>
          columns={columns}
          rows={infosystem.environments || []}
        />
      </CardContent>
    </Card>
  );
};

const Overview: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const { openDialog } = useModal();
  const canManage = useCanManageInfosystems(infosystem.customer);
  const canCreate = useCanCreateInfosystems(infosystem.customer);
  const { getOrganizationsBreadcrumbItem, getOrganizationBreadcrumbItem } =
    usePresetBreadcrumbItems();
  useTitle(infosystem.name, '', 'browser');
  const breadcrumbItems = useMemo<IBreadcrumbItem[]>(
    () => [
      getOrganizationsBreadcrumbItem(),
      getOrganizationBreadcrumbItem({
        uuid: infosystem.customer,
        name: infosystem.customer_name,
      }),
      {
        key: 'organization-infosystems',
        text: translate('Infosystems'),
        to: 'organization-infosystems',
        params: { uuid: infosystem.customer },
      },
      {
        key: 'infosystem-overview',
        text: infosystem.name,
        active: true,
        truncate: true,
        dropdown: (close) => (
          <InfosystemBreadcrumbPopover
            customerUuid={infosystem.customer}
            currentUuid={infosystem.uuid}
            close={close}
          />
        ),
      },
    ],
    [infosystem],
  );
  useBreadcrumbs(breadcrumbItems);
  return (
    <div
      className={classNames(
        PAGE_CONTAINER_CLASSNAME,
        'my-5 flex flex-col gap-5',
      )}
    >
      <Card>
        <CardHeader>
          <CardTitle>{infosystem.name}</CardTitle>
          {canManage && (
            <CardToolbar>
              <BaseButton
                variant="tertiary"
                label={translate('Edit')}
                iconNode={<PencilSimpleIcon weight="bold" />}
                onClick={() =>
                  openDialog(EditSystemDialog, { resolve: { infosystem } })
                }
              />
            </CardToolbar>
          )}
        </CardHeader>
        <CardContent>
          <PropertyList variant="summary">
            <PropertyItem
              label={translate('Organization')}
              value={infosystem.customer_name}
            />
            <PropertyItem
              label={translate('External reference')}
              value={infosystem.external_ref}
            />
            <PropertyItem
              label={translate('Started from template')}
              value={infosystem.template_name}
            />
            <PropertyItem
              label={translate('Description')}
              value={infosystem.description}
            />
          </PropertyList>
        </CardContent>
      </Card>
      <EnvironmentsCard infosystem={infosystem} canAdd={canCreate} />
    </div>
  );
};

/** An infosystem as it is registered: its details and its environments. */
export const InfosystemOverview: FC = () => {
  const { params } = useCurrentStateAndParams();
  const { data, isLoading, error, refetch } = useSystem(params.uuid);
  useEffect(() => {
    if (getErrorStatus(error) === 404) {
      goToNotFound();
    }
  }, [error]);
  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (!data) {
    return error ? <LoadingErred loadData={refetch} /> : null;
  }
  return <Overview infosystem={data} />;
};
