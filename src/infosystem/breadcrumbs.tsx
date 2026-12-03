import { useCurrentStateAndParams } from '@uirouter/react';
import { FC } from 'react';
import { infosystemEnvironmentsList, infosystemsList } from 'waldur-js-client';

import { translate } from '@/i18n';
import { BreadcrumbDropdown } from '@/navigation/header/breadcrumb/BreadcrumbDropdown';

import { getKindLabel } from './environments';

/** The other infosystems of the organization, from an infosystem's crumb. */
export const InfosystemBreadcrumbPopover: FC<{
  customerUuid: string;
  currentUuid: string;
  close?: () => void;
}> = ({ customerUuid, currentUuid, close }) => (
  <BreadcrumbDropdown
    fetcher={infosystemsList}
    queryKey="infosystems-breadcrumb"
    queryField="name"
    params={{ customer_uuid: customerUuid }}
    getItem={(row) => ({
      to: 'infosystem-system.dashboard',
      params: { uuid: row.uuid },
      title: row.name,
      subtitle: row.environments
        .map((environment) => getKindLabel(environment.kind))
        .join(', '),
      isCurrent: row.uuid === currentUuid,
    })}
    placeholder={translate('Type in name of infosystem...')}
    emptyMessage={translate('There are no infosystems.')}
    close={close}
  />
);

/**
 * The environments of an infosystem, from an environment's crumb. Switching
 * keeps the page, so staging's Topology opens from production's.
 */
export const EnvironmentBreadcrumbPopover: FC<{
  infosystemUuid: string;
  currentUuid: string;
  close?: () => void;
}> = ({ infosystemUuid, currentUuid, close }) => {
  const { state } = useCurrentStateAndParams();
  const target = state.name?.startsWith('infosystem.')
    ? state.name
    : 'infosystem.dashboard';
  return (
    <BreadcrumbDropdown
      fetcher={infosystemEnvironmentsList}
      queryKey="infosystem-environments-breadcrumb"
      queryField="name"
      params={{ infosystem_uuid: infosystemUuid }}
      getItem={(row) => ({
        to: target,
        params: { infosystem_uuid: row.uuid },
        title: row.name,
        subtitle: getKindLabel(row.kind),
        isCurrent: row.uuid === currentUuid,
      })}
      placeholder={translate('Type in name of environment...')}
      emptyMessage={translate('There are no environments.')}
      close={close}
    />
  );
};
