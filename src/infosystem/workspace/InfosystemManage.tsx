import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  InfosystemEnvironment,
  infosystemEnvironmentsPartialUpdate,
} from 'waldur-js-client';

import { Card, CardContent, CardHeader, CardTitle } from 'waldur-ui';

import { Panel } from '@/core/Panel';
import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PageBarTab } from '@/navigation/types';
import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { PermissionEnum } from '@/permissions/enums';
import { RemovalActionButton } from '@/table/RemovalActionButton';
import { useUser } from '@/workspace/hooks';

import { INFOSYSTEM_QUERY_KEY, useCanDeleteInfosystems } from '../hooks';
import { useInfosystemDelete } from '../InfosystemActions';
import {
  InfosystemFormFields,
  InfosystemFormValues,
  toInfosystemBody,
  toInfosystemFormValues,
} from '../InfosystemFormFields';
import { canWriteInfosystems } from '../permissions';
import { InfosystemTeam } from '../team/InfosystemTeam';

import { useCurrentInfosystem } from './useCurrentInfosystem';

interface TabProps {
  infosystem: InfosystemEnvironment;
}

/** The infosystem's details, edited in place. */
const InfosystemGeneral: FC<TabProps> = ({ infosystem }) => {
  const initialValues = useMemo(
    () => toInfosystemFormValues(infosystem),
    [infosystem],
  );
  const update = useManagedMutation<unknown, unknown, InfosystemFormValues>({
    mutationFn: (values) =>
      infosystemEnvironmentsPartialUpdate({
        path: { uuid: infosystem.uuid },
        body: toInfosystemBody(values),
      }),
    successMessage: translate('Infosystem has been updated.'),
    errorMessage: translate('Unable to update infosystem.'),
    closeModal: false,
    invalidateQueries: [{ queryKey: [INFOSYSTEM_QUERY_KEY] }],
  });
  return (
    <Card>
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
  );
};

/** Deletes the infosystem, then goes back to the list. */
const InfosystemRemove: FC<TabProps> = ({ infosystem }) => {
  const router = useRouter();
  const remove = useInfosystemDelete(infosystem, {
    onDeleted: () => router.stateService.go('infosystems'),
  });
  return (
    <Panel
      title={translate('Delete infosystem')}
      cardBordered
      actions={
        <RemovalActionButton
          action={() => remove.mutate()}
          title={translate('Delete')}
          disabled={remove.isPending}
          tooltip={remove.isPending ? translate('Deleting...') : undefined}
        />
      }
    >
      <ul className="text-secondary">
        <li>
          {translate(
            'Deletes the infosystem with its components and bindings.',
          )}
        </li>
        <li>{translate('The resources themselves are not changed.')}</li>
        <li>{translate('A deleted infosystem cannot be restored.')}</li>
      </ul>
    </Panel>
  );
};

const ManageTabs: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  // Deleting takes its own permission, which a role may lack while it may
  // change the infosystem.
  // Whoever may change the team sees it: an owner, or a manager of the
  // infosystem.
  const canSeeTeam = canWriteInfosystems(
    useUser(),
    infosystem.customer,
    PermissionEnum.CREATE_INFOSYSTEM_PERMISSION,
    infosystem.uuid,
  );
  const canDelete = useCanDeleteInfosystems(
    infosystem.customer,
    infosystem.uuid,
  );
  const tabs = useMemo<PageBarTab<TabProps>[]>(
    () =>
      [
        {
          key: 'general',
          component: InfosystemGeneral,
          title: translate('General'),
        },
        canSeeTeam && {
          key: 'team',
          component: InfosystemTeam,
          title: translate('Team'),
        },
        canDelete && {
          key: 'remove',
          component: InfosystemRemove,
          title: translate('Remove'),
        },
      ].filter(Boolean),
    [canDelete, canSeeTeam],
  );
  // The tabs in the page bar, as the project's Edit view has them; the
  // open one is named by ?tab.
  const { tabSpec } = usePageTabsTransmitter(tabs);
  return tabSpec ? <tabSpec.component infosystem={infosystem} /> : null;
};

/** The infosystem's settings and its removal, each a tab of the Edit view. */
export const InfosystemManage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <ManageTabs infosystem={infosystem} /> : null;
};
