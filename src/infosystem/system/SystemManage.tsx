import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Infosystem,
  infosystemsDestroy,
  infosystemsPartialUpdate,
} from 'waldur-js-client';

import { Card, CardContent, CardHeader, CardTitle } from 'waldur-ui';

import { Panel } from '@/core/Panel';
import { required } from '@/core/validators';
import { StringGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PageBarTab } from '@/navigation/types';
import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { RemovalActionButton } from '@/table/RemovalActionButton';

import { SYSTEM_QUERY_KEY } from '../environments';
import { useCanDeleteInfosystems, useCanManageInfosystems } from '../hooks';

import { useCurrentSystem } from './SystemContainer';

interface TabProps {
  infosystem: Infosystem;
}

interface Values {
  name: string;
  description?: string;
  external_ref?: string;
}

/** The infosystem's details, edited in place. */
const SystemGeneral: FC<TabProps> = ({ infosystem }) => {
  const initialValues = useMemo(
    () => ({
      name: infosystem.name,
      description: infosystem.description,
      external_ref: infosystem.external_ref,
    }),
    [infosystem],
  );
  const update = useManagedMutation<unknown, unknown, Values>({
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
    closeModal: false,
    invalidateQueries: [{ queryKey: [SYSTEM_QUERY_KEY, infosystem.uuid] }],
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle as="div" className="mb-0">
          {translate('Details')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Form<Values>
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
              <StringGroup
                name="name"
                label={translate('Name')}
                required
                validate={required}
                disabled={submitting}
              />
              <TextGroup
                name="description"
                label={translate('Description')}
                disabled={submitting}
              />
              <StringGroup
                name="external_ref"
                label={translate('External reference')}
                description={translate(
                  'Identifier of the system in an external register.',
                )}
                disabled={submitting}
                spaceless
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
  );
};

/** Deletes the infosystem with its environments, then goes to the list. */
const SystemRemove: FC<TabProps> = ({ infosystem }) => {
  const router = useRouter();
  const remove = useManagedMutation({
    mutationFn: () => infosystemsDestroy({ path: { uuid: infosystem.uuid } }),
    successMessage: translate('Infosystem has been deleted.'),
    errorMessage: translate('Unable to delete infosystem.'),
    closeModal: false,
    onSuccess: () => router.stateService.go('infosystems'),
  });
  const count = infosystem.environments?.length || 0;
  return (
    <Panel
      title={translate('Delete infosystem')}
      cardBordered
      actions={
        <RemovalActionButton
          action={() => remove.mutate(undefined)}
          title={translate('Delete')}
          disabled={remove.isPending}
          tooltip={remove.isPending ? translate('Deleting...') : undefined}
        />
      }
    >
      <ul className="text-secondary">
        <li>
          {translate(
            'Deletes the infosystem with its {count} environment(s), their components and bindings.',
            { count },
          )}
        </li>
        <li>{translate('The resources themselves are not changed.')}</li>
        <li>{translate('A deleted infosystem cannot be restored.')}</li>
      </ul>
    </Panel>
  );
};

const ManageTabs: FC<TabProps> = ({ infosystem }) => {
  const canManage = useCanManageInfosystems(infosystem.customer);
  const canDelete = useCanDeleteInfosystems(infosystem.customer);
  const tabs = useMemo<PageBarTab<TabProps>[]>(
    () =>
      [
        canManage && {
          key: 'general',
          component: SystemGeneral,
          title: translate('General'),
        },
        canDelete && {
          key: 'remove',
          component: SystemRemove,
          title: translate('Remove'),
        },
      ].filter(Boolean),
    [canManage, canDelete],
  );
  const { tabSpec } = usePageTabsTransmitter(tabs);
  return tabSpec ? <tabSpec.component infosystem={infosystem} /> : null;
};

/** The infosystem's details and its removal, each a tab of the Edit view. */
export const SystemManage: FC = () => {
  const { data } = useCurrentSystem();
  return data ? <ManageTabs infosystem={data} /> : null;
};
