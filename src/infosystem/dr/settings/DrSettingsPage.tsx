import { PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useMemo } from 'react';
import {
  DrProfile,
  DrStore,
  infosystemDrProfilesDestroy,
  infosystemDrStoresDestroy,
  infosystemEnvironmentsDrPolicyRetrieve,
  infosystemEnvironmentsList,
  marketplacePublicOfferingsRetrieve,
  projectsRetrieve,
} from 'waldur-js-client';

import { getDateLocale } from 'waldur-i18n-runtime';
import { BaseButton, Tooltip } from 'waldur-ui';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';
import { renderFieldOrDash } from '@/table/utils';
import { useCustomer } from '@/workspace/hooks';

import { DR_QUERY_KEY } from '../labels';
import { useDrProfiles, useDrStores } from '../queries';

import { getEncryptionLabel, StoreWizard } from './StoreWizard';
import { TargetWizard } from './TargetWizard';

interface Usage {
  /** The infosystems whose DR policy uses each store, by its uuid. */
  stores: Map<string, string[]>;
  /** The infosystems whose DR policy recovers onto each target. */
  profiles: Map<string, string[]>;
}

const add = (map: Map<string, string[]>, key: string, name: string) =>
  map.set(key, [...(map.get(key) || []), name]);

/**
 * Which infosystems of the organization use each store and target. The API
 * says it only through each infosystem's policy, so each is asked.
 */
export const useSettingsUsage = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'settings-usage', customerUuid],
    queryFn: async (): Promise<Usage> => {
      const infosystems = await getAllPages((page) =>
        infosystemEnvironmentsList({
          query: {
            customer_uuid: customerUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      );
      const usage: Usage = { stores: new Map(), profiles: new Map() };
      const policies = await Promise.all(
        infosystems.map((infosystem) =>
          infosystemEnvironmentsDrPolicyRetrieve({
            path: { uuid: infosystem.uuid },
          })
            .then((response) => ({ infosystem, policy: response.data }))
            .catch(() => null),
        ),
      );
      for (const item of policies) {
        // The API answers the defaults while no policy is saved.
        if (!item?.policy?.created) continue;
        if (item.policy.store) {
          add(usage.stores, item.policy.store, item.infosystem.name);
        }
        for (const profile of item.policy.profiles || []) {
          add(usage.profiles, profile, item.infosystem.name);
        }
      }
      return usage;
    },
    enabled: Boolean(customerUuid),
  });

const UsedBy: FC<{ names?: string[] }> = ({ names }) =>
  names?.length ? (
    <Tooltip
      label={new Intl.ListFormat(getDateLocale(), {
        type: 'conjunction',
      }).format(names)}
    >
      <span>
        {names.length === 1
          ? translate('1 infosystem')
          : translate('{count} infosystems', { count: names.length })}
      </span>
    </Tooltip>
  ) : (
    <span className="text-tertiary">{translate('None')}</span>
  );

/** Why a store or target cannot be deleted, while a policy uses it. */
const usedReason = (names?: string[]) =>
  names?.length
    ? translate('Used by the DR policy of {names}.', {
        names: names.join(', '),
      })
    : undefined;

const DeleteAction: FC<{
  title: string;
  name: string;
  usedBy?: string[];
  remove(): Promise<unknown>;
  confirmBody: ReactNode;
}> = ({ title, name, usedBy, remove, confirmBody }) => {
  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => remove(),
    successMessage: translate('{name} has been deleted.', { name }),
    errorMessage: translate('Unable to delete {name}.', { name }),
    closeModal: false,
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
    confirmation: {
      title,
      body: confirmBody,
      options: { forDeletion: true },
    },
  });
  const reason = usedReason(usedBy);
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={() => mutation.mutate()}
      disabled={Boolean(reason) || mutation.isPending}
      tooltip={reason}
    />
  );
};

/** The name of an offering a target lands on, when the viewer may see it. */
const OfferingName: FC<{ uuid?: string | null }> = ({ uuid }) => {
  const query = useQuery({
    queryKey: ['DrTargetOffering', uuid],
    queryFn: () =>
      marketplacePublicOfferingsRetrieve({ path: { uuid } }).then(
        (response) => response.data.name,
      ),
    enabled: Boolean(uuid),
  });
  return <>{renderFieldOrDash(uuid ? query.data || uuid : null)}</>;
};

const ProjectName: FC<{ uuid?: string | null }> = ({ uuid }) => {
  const query = useQuery({
    queryKey: ['DrTargetProject', uuid],
    queryFn: () =>
      projectsRetrieve({ path: { uuid } }).then(
        (response) => response.data.name,
      ),
    enabled: Boolean(uuid),
  });
  return <>{renderFieldOrDash(uuid ? query.data || uuid : null)}</>;
};

const StoresTable: FC<{ customer: string; usage?: Usage }> = ({
  customer,
  usage,
}) => {
  const { openDialog } = useModal();
  const stores = useDrStores(customer);
  const rows = useMemo(() => stores.data || [], [stores.data]);
  const tableProps = useRowsTable(`DrSettingsStores-${customer}`, rows, [
    stores.data,
    usage,
  ]);
  const open = (store?: DrStore) =>
    openDialog(StoreWizard, { resolve: { customer, store }, size: 'lg' });
  const columns: Column<DrStore>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => (
        <span className="font-medium text-primary">{row.name}</span>
      ),
    },
    { title: translate('Endpoint'), render: ({ row }) => <>{row.endpoint}</> },
    { title: translate('Bucket'), render: ({ row }) => <>{row.bucket}</> },
    {
      title: translate('Region'),
      render: ({ row }) => renderFieldOrDash(row.region),
    },
    {
      title: translate('Encryption'),
      render: ({ row }) => <>{getEncryptionLabel(row.encryption || 'none')}</>,
    },
    {
      title: translate('Object lock'),
      render: ({ row }) =>
        renderFieldOrDash(
          row.object_lock_days
            ? translate('{days} days', { days: row.object_lock_days })
            : null,
        ),
    },
    {
      title: translate('Used by'),
      // A dash until the policies are read: "None" would be a guess.
      render: ({ row }) =>
        usage ? (
          <UsedBy names={usage.stores.get(row.uuid)} />
        ) : (
          renderFieldOrDash(null)
        ),
    },
  ];
  return (
    <Table<DrStore>
      {...tableProps}
      loading={tableProps.loading || stores.isLoading}
      columns={columns}
      title={translate('Package stores')}
      verboseName={translate('package stores')}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No package store yet: an infosystem cannot be backed up without one.',
      )}
      tableActions={
        <BaseButton
          variant="primary"
          size="lg"
          label={translate('Add store')}
          iconNode={<PlusIcon weight="bold" />}
          onClick={() => open()}
        />
      }
      rowActions={({ row }) => (
        <ActionsDropdown row={row} refetch={tableProps.fetch}>
          <ActionItem
            title={translate('Edit')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            action={() => open(row)}
          />
          <DeleteAction
            title={translate('Delete package store')}
            name={row.name}
            usedBy={usage?.stores.get(row.uuid)}
            remove={() =>
              infosystemDrStoresDestroy({ path: { uuid: row.uuid } })
            }
            confirmBody={translate(
              'Delete the package store {name}? The packages in its bucket stay there.',
              { name: <b>{row.name}</b> },
              formatJsxTemplate,
            )}
          />
        </ActionsDropdown>
      )}
    />
  );
};

const TargetsTable: FC<{ customer: string; usage?: Usage }> = ({
  customer,
  usage,
}) => {
  const { openDialog } = useModal();
  const profiles = useDrProfiles(customer);
  const rows = useMemo(() => profiles.data || [], [profiles.data]);
  const tableProps = useRowsTable(`DrSettingsTargets-${customer}`, rows, [
    profiles.data,
    usage,
  ]);
  const open = (profile?: DrProfile) =>
    openDialog(TargetWizard, { resolve: { customer, profile }, size: 'lg' });
  const columns: Column<DrProfile>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => (
        <span className="font-medium text-primary">{row.name}</span>
      ),
    },
    {
      title: translate('Target offering'),
      render: ({ row }) => <OfferingName uuid={row.target_offering} />,
    },
    {
      title: translate('Target project'),
      render: ({ row }) => <ProjectName uuid={row.target_project} />,
    },
    {
      title: translate('Used by'),
      // A dash until the policies are read: "None" would be a guess.
      render: ({ row }) =>
        usage ? (
          <UsedBy names={usage.profiles.get(row.uuid)} />
        ) : (
          renderFieldOrDash(null)
        ),
    },
  ];
  return (
    <Table<DrProfile>
      {...tableProps}
      loading={tableProps.loading || profiles.isLoading}
      columns={columns}
      title={translate('Restore targets')}
      verboseName={translate('restore targets')}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No restore target yet: a recovery and a validation need one to rebuild the system on.',
      )}
      tableActions={
        <BaseButton
          variant="primary"
          size="lg"
          label={translate('Add target')}
          iconNode={<PlusIcon weight="bold" />}
          onClick={() => open()}
        />
      }
      rowActions={({ row }) => (
        <ActionsDropdown row={row} refetch={tableProps.fetch}>
          <ActionItem
            title={translate('Edit')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            action={() => open(row)}
          />
          <DeleteAction
            title={translate('Delete restore target')}
            name={row.name}
            usedBy={usage?.profiles.get(row.uuid)}
            remove={() =>
              infosystemDrProfilesDestroy({ path: { uuid: row.uuid } })
            }
            confirmBody={translate(
              'Delete the restore target {name}?',
              { name: <b>{row.name}</b> },
              formatJsxTemplate,
            )}
          />
        </ActionsDropdown>
      )}
    />
  );
};

/**
 * The organization's disaster recovery settings: where packages are stored
 * and where restores land, shared by the DR policies of its infosystems.
 */
export const DrSettingsPage: FC = () => {
  const customer = useCustomer();
  const usage = useSettingsUsage(customer?.uuid);
  if (!customer) return null;
  return (
    <div className="flex flex-col gap-6" data-testid="dr-settings">
      <StoresTable customer={customer.uuid} usage={usage.data} />
      <TargetsTable customer={customer.uuid} usage={usage.data} />
    </div>
  );
};
