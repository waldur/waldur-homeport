import { ChartBarIcon, TableIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  marketplaceProviderResourcesTeamList,
  marketplaceResourcesTeamList,
  Resource,
} from 'waldur-js-client';

import {
  BaseButton,
  SegmentedControl,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
} from 'waldur-ui';

import { UI_STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { getErrorStatus } from '@/error/utils';
import { Select } from '@/form/select';
import { translate } from '@/i18n';
import { NoResult } from '@/navigation/header/search/NoResult';
import { isReadOnlyProjectReader } from '@/permissions/isReadOnlyProjectReader';
import { useUser } from '@/workspace/hooks';

import { ResourceUsageTabsContainer } from '../usage/ResourceUsageTabsContainer';
import { UsageExportDropdown } from '../usage/UsageExportDropdown';
import { getComponentsAndUsages } from '../usage/utils';
import { getUsageHistoryPeriodOptions } from '../usage/utils';

export const UsageCard = ({
  resource,
  providerView = false,
}: {
  resource: Resource;
  // Opened from the provider workspace: the offering and the team are read
  // through the provider endpoints, as the consumer's answer 404 to a user
  // with a role only on the offering's side.
  providerView?: boolean;
}) => {
  const [mode, setMode] = useState<'chart' | 'table'>('chart');
  const resourceRef = useMemo(
    () => ({
      name: resource.name,
      uuid: resource.uuid,
      customer_name: resource.customer_name,
      project_name: resource.project_name,
      backend_id: resource.backend_id,
      current_usages: resource.current_usages,
      limits: resource.limits,
    }),
    [resource],
  );
  const periodOptions = useMemo(
    () => getUsageHistoryPeriodOptions(resource.created),
    [resource],
  );
  const [period, setPeriod] = useState(
    periodOptions.length > 1
      ? periodOptions[periodOptions.length - 2].value
      : periodOptions[0].value,
  );

  const [users, setUsers] = useState([]);
  // The team stays closed to a call manager reading what their call allocated;
  // the per-user filter is left out for them rather than failing.
  const user = useUser();
  const canListTeam =
    providerView ||
    !isReadOnlyProjectReader(user, {
      uuid: resource.project_uuid,
      customer_uuid: resource.customer_uuid,
    });
  const {
    data: team,
    isLoading: teamIsLoading,
    error: teamError,
    refetch: refetchTeam,
  } = useQuery({
    queryKey: ['ResourceTeam', resource.uuid, providerView],

    queryFn: () =>
      (providerView
        ? marketplaceProviderResourcesTeamList
        : marketplaceResourcesTeamList)({
        path: { uuid: resource.uuid },
      }).then((r) => r.data),

    staleTime: UI_STALE_TIME,
    enabled: canListTeam,
    // The team only feeds the optional per-user filter, so its failure must
    // not send the page to the error redirect.
    meta: { skipGlobalErrorRedirect: true },
  });
  // The team route refuses callers who may not list the project's members
  // (403: e.g. a role only on a resource project or a site-wide role) and
  // hides concealed resources (404). They get the card without the filter,
  // as when no user has usage, rather than an error.
  const teamRefused = [403, 404].includes(getErrorStatus(teamError));

  const {
    isLoading: loading,
    error,
    data: value,
  } = useQuery({
    queryKey: ['UsageCard', resourceRef, period, providerView],
    queryFn: () =>
      getComponentsAndUsages(resourceRef.uuid, period, {
        providerView,
        offeringUuid: resource.offering_uuid,
      }),
  });

  const usersFilterOptions = useMemo(() => {
    if (!team?.length || !value?.userUsages?.length) return [];
    return team.filter((user) =>
      value.userUsages.some(
        (record) =>
          record.username === user.offering_user_username && record.usage > 0,
      ),
    );
  }, [team, value]);

  // The tab is offered whenever the resource bills on usage or limits, so this
  // component must render something for every state it can be opened in.
  // Returning null left the panel entirely blank while a resource was still
  // being created -- which is exactly when a customer goes looking for it.
  if (!resource.is_usage_based && !resource.is_limit_based) {
    return null;
  }
  if (resource.state === 'Creating') {
    return (
      <Card bordered>
        <CardContent>
          <NoResult
            title={translate('No usage yet')}
            message={translate(
              'Usage is recorded once the resource has been created. Come back after provisioning finishes.',
            )}
            noAction
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card bordered>
      <CardHeader>
        <CardTitle as="div">
          <h3>{translate('Usage history')}</h3>
        </CardTitle>
        <CardToolbar className="gap-3">
          {teamError && !teamRefused && !team ? (
            <LoadingErred message={translate('Error')} loadData={refetchTeam} />
          ) : usersFilterOptions.length > 0 || users.length > 0 ? (
            // A selection outlives a change of period, so the filter stays
            // while it applies, even if the new period has no user to offer.
            //
            // Fixed, not content-sized: the select fills its container, so on
            // its own it would claim the whole toolbar row and push the other
            // controls onto the next one, or grow with each chip.
            <div className="w-[250px]">
              <Select
                size="lg"
                getOptionValue={(option) => option.uuid}
                getOptionLabel={(option) => option.full_name || option.username}
                value={users}
                isMulti
                placeholder={translate('All users')}
                onChange={(value) => setUsers(value)}
                options={usersFilterOptions}
                isLoading={teamIsLoading}
              />
            </div>
          ) : null}
          {periodOptions.length > 1 && (
            <SegmentedControl<number>
              size="lg"
              aria-label={translate('Time period')}
              options={periodOptions}
              value={period}
              onValueChange={setPeriod}
            />
          )}
          <UsageExportDropdown
            resource={resourceRef}
            data={value}
            // Mirror the chart's user filter; empty selection exports all usernames, incl. robot accounts
            users={users}
            months={period}
          />

          <BaseButton
            tooltip={
              mode === 'chart'
                ? translate('Show as table')
                : translate('Show as chart')
            }
            variant="tertiary"
            size="lg"
            onClick={() =>
              setMode((prev) => (prev === 'chart' ? 'table' : 'chart'))
            }
            iconNode={
              mode === 'chart' ? (
                <TableIcon weight="bold" />
              ) : (
                <ChartBarIcon weight="bold" />
              )
            }
          />
        </CardToolbar>
      </CardHeader>
      <CardContent>
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <>
            {translate('Unable to load data')}
            <br />
            {error.message}
          </>
        ) : !value.components.length ? (
          <h3>
            {translate('Offering does not have any usage-based components.')}
          </h3>
        ) : (
          <ResourceUsageTabsContainer
            resource={resourceRef}
            data={value}
            months={period}
            hideHeader={true}
            displayMode={mode}
            users={users}
          />
        )}
      </CardContent>
    </Card>
  );
};
