import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Infosystem, InfosystemEnvironmentSummary } from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  NoResult,
} from 'waldur-ui';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

import { EnvironmentKindBadge } from '../environments';
import { useCanCreateInfosystems } from '../hooks';
import { InfosystemStateBadge } from '../InfosystemsTable';

import { AddEnvironmentDialog } from './AddEnvironmentDialog';
import { useCurrentSystem } from './SystemContainer';

const columns: Column<InfosystemEnvironmentSummary>[] = [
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
    title: translate('Environment'),
    render: ({ row }) => <EnvironmentKindBadge kind={row.kind} />,
  },
  {
    title: translate('State'),
    render: ({ row }) => <InfosystemStateBadge state={row.state} />,
  },
  {
    title: translate('Project'),
    render: ({ row }) => row.project_name || translate('Whole organization'),
  },
  {
    title: translate('Components'),
    render: ({ row }) => row.components_count,
  },
];

/** Opens the dialog that adds an environment, empty, copied or templated. */
export const useAddEnvironment = (infosystem: Infosystem) => {
  const { openDialog } = useModal();
  const canAdd = useCanCreateInfosystems(infosystem.customer);
  return canAdd
    ? () =>
        openDialog(AddEnvironmentDialog, {
          resolve: { infosystem },
          size: 'lg',
        })
    : undefined;
};

const EnvironmentsCard: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const add = useAddEnvironment(infosystem);
  const environments = infosystem.environments || [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{translate('Environments')}</CardTitle>
        {add && environments.length > 0 && (
          <CardToolbar>
            <BaseButton
              variant="primary"
              label={translate('Add environment')}
              iconNode={<PlusCircleIcon weight="bold" />}
              onClick={add}
            />
          </CardToolbar>
        )}
      </CardHeader>
      <CardContent>
        {environments.length ? (
          <SimpleTable<InfosystemEnvironmentSummary>
            columns={columns}
            rows={environments}
          />
        ) : (
          <NoResult
            title={translate('No environments yet')}
            message={translate(
              'Add production, staging or test, empty, from a template or as a copy of another.',
            )}
            buttonTitle={translate('Add environment')}
            callback={add}
            noAction={!add}
          />
        )}
      </CardContent>
    </Card>
  );
};

/** The infosystem's environments, and adding one. */
export const SystemEnvironments: FC = () => {
  const { data } = useCurrentSystem();
  return data ? <EnvironmentsCard infosystem={data} /> : null;
};
