import { useCurrentStateAndParams } from '@uirouter/react';
import { FunctionComponent, useMemo } from 'react';
import { marketplaceOfferingUsersList, User } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { OfferingUserStateField } from '@/marketplace/OfferingUserStateField';
import { PROVIDER_OFFERING_USERS_FORM_ID } from '@/marketplace/service-providers/constants';
import { getAccountWarningsColumn } from '@/marketplace/service-providers/offering-users/AccountWarningBadges';
import { OfferingUsersExpandableRow } from '@/marketplace/service-providers/offering-users/OfferingUsersExpandableRow';
import { ProviderOfferingUsersFilter } from '@/marketplace/service-providers/offering-users/ProviderOfferingUsersFilter';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { createAttentionOfferingUsersFetcher } from '@/user/createAttentionOfferingUsersFetcher';
import { useUser } from '@/workspace/hooks';
import { checkIsStaffOrSupport } from '@/workspace/selectors';

import { UserPosixIdentitiesButton } from './UserPosixIdentitiesButton';

interface OwnProps {
  user?: User;
  hasActionBar?: boolean;
  fullWidth?: boolean;
  cardBordered?: boolean;
}

export const UserOfferingList: FunctionComponent<OwnProps> = ({
  hasActionBar = true,
  fullWidth,
  cardBordered = true,
  ...props
}) => {
  const { params } = useCurrentStateAndParams();
  const filterAttention =
    params?.filterAttention === true || params?.filterAttention === 'true';

  const currentUser = useUser();
  const user = props.user || currentUser;
  const filterValues = useFilterValues('UserOfferingList');
  // Staff and support helping somebody see what is wrong with their accounts;
  // the API sends no warnings to the account holder.
  const showWarnings =
    checkIsStaffOrSupport(currentUser) && user?.uuid !== currentUser?.uuid;

  const initialFilters = useMemo(() => {
    if (filterAttention || !params?.filterState) {
      return undefined;
    }
    return { state: params.filterState };
  }, [filterAttention, params?.filterState]);

  const filter = useMemo(
    () => ({
      provider_uuid: filterValues?.provider?.customer_uuid,
      offering_uuid: filterValues?.offering?.uuid,
      state: filterValues?.state?.map((option) => option.value),
      warning: showWarnings
        ? filterValues?.warning?.map((option) => option.value)
        : undefined,
      user_uuid: user?.uuid,
    }),
    [filterValues, user, showWarnings],
  );

  const fetchData = useMemo(() => {
    if (filterAttention && user?.uuid) {
      return createAttentionOfferingUsersFetcher(user.uuid);
    }
    return createFetcher(marketplaceOfferingUsersList);
  }, [filterAttention, user?.uuid]);

  const tableProps = useTable({
    table: filterAttention ? 'UserOfferingList-attention' : 'UserOfferingList',
    syncFiltersToURL: !filterAttention,
    initialFilters,
    fetchData,
    filter: filterAttention ? { user_uuid: user?.uuid } : filter,
    queryField: filterAttention ? undefined : 'query',
  });

  const columns = [
    {
      title: translate('Offering'),
      render: ({ row }) => <>{row.offering_name}</>,
    },
    {
      title: translate('Username'),
      render: ({ row }) => <>{renderFieldOrDash(row.username)}</>,
    },
    isFeatureVisible(MarketplaceFeatures.show_posix_id_pools) && {
      title: translate('UID'),
      render: ({ row }) => <>{renderFieldOrDash(row.uidnumber)}</>,
    },
    isFeatureVisible(MarketplaceFeatures.show_posix_id_pools) && {
      title: translate('GID'),
      render: ({ row }) => <>{renderFieldOrDash(row.primarygroup)}</>,
    },
    {
      title: translate('Created at'),
      render: ({ row }) => <>{formatDateTime(row.created)}</>,
    },
    {
      title: translate('State'),
      render: OfferingUserStateField,
    },
    showWarnings && getAccountWarningsColumn(),
    isFeatureVisible(MarketplaceFeatures.display_user_tos) && {
      title: translate('Consent status'),
      render: ({ row }) => (
        <>
          {row.has_consent ? translate('Accepted') : translate('Not accepted')}
        </>
      ),
    },
  ];

  return (
    <Table
      {...tableProps}
      columns={columns}
      verboseName={translate('remote accounts')}
      showPageSizeSelector={true}
      hasQuery={!filterAttention}
      hasActionBar={hasActionBar}
      fullWidth={fullWidth}
      cardBordered={cardBordered}
      filters={
        filterAttention ? undefined : (
          <ProviderOfferingUsersFilter
            hasOrganizationColumn={true}
            hasWarningFilter={showWarnings}
          />
        )
      }
      expandableRow={OfferingUsersExpandableRow}
      formId={PROVIDER_OFFERING_USERS_FORM_ID}
      tableActions={<UserPosixIdentitiesButton userUuid={user?.uuid} />}
    />
  );
};
