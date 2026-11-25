import {
  ArrowsClockwiseIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useEffect, useMemo, useRef, useState } from 'react';
import {
  DrPreflightRow,
  Infosystem,
  infosystemsDrManifestRetrieve,
  infosystemsDrPreflightRetrieve,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormText,
  NoResult,
  PropertyItem,
  PropertyList,
  Tabs,
} from 'waldur-ui';

import { formatRelative } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useUrlTab } from '@/navigation/useUrlTab';
import { PermissionEnum } from '@/permissions/enums';
import { propVal } from '@/property/propertyFields';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsMenu } from '@/table/ActionsDropdown';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';
import { useUser } from '@/workspace/hooks';

import { useCanManageInfosystems, useCanRequestDr } from '../hooks';
import { canWriteInfosystems } from '../permissions';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import {
  ShareStatusAction,
  ShowManifestAction,
  useOpenOperation,
} from './actions';
import { ActiveOperationBanner } from './ActiveOperationBanner';
import { ApplicationChecksTable } from './checks';
import { DrOperationsTable } from './DrOperationsTable';
import { DrPackagesTable } from './DrPackagesTable';
import {
  DR_QUERY_KEY,
  getConsistencyLabel,
  getExecutorLabel,
  getSupportLabel,
  SUPPORT_VARIANTS,
} from './labels';
import { DrServicesSummary, ProtectionStatusBadge } from './protection';
import {
  useDrPolicy,
  useDrProfiles,
  useDrStores,
  useRefreshWhenOperationEnds,
} from './queries';
import {
  LastValidationBadge,
  useValidationCount,
  ValidationsTable,
} from './validation';

const RecoveryTab = lazyComponent(() =>
  import('./recovery').then((module) => ({
    default: module.RecoveryTab,
  })),
);

const DrPolicyDialog = lazyComponent(() =>
  import('./DrPolicyDialog').then((module) => ({
    default: module.DrPolicyDialog,
  })),
);

/**
 * How the infosystem is protected: one policy per infosystem, so a summary
 * with an Edit action rather than a table, and a call to set it up while
 * there is none.
 */
const ProtectionTab: FC<{
  infosystem: Infosystem;
  canManage: boolean;
  canManageTeam: boolean;
}> = ({ infosystem, canManage, canManageTeam }) => {
  const { openDialog } = useModal();
  const policy = useDrPolicy(infosystem);
  const stores = useDrStores(infosystem.customer);
  const profiles = useDrProfiles(infosystem.customer);
  if (policy.isLoading) return <LoadingSpinner />;
  if (policy.error) return <LoadingErred loadData={() => policy.refetch()} />;
  const data = policy.data;
  const edit = () =>
    openDialog(DrPolicyDialog, {
      resolve: { infosystem, policy: data },
      size: 'lg',
    });

  // The API answers the defaults until a policy is saved.
  if (!data.created) {
    return (
      <Card>
        <CardContent>
          <NoResult
            icon={<ShieldCheckIcon weight="bold" size={24} />}
            title={translate('Not protected yet')}
            message={
              canManage
                ? translate(
                    'Choose where its packages are stored and where a restore goes, then back it up.',
                  )
                : translate('No DR policy is set up for this infosystem.')
            }
            buttonTitle={translate('Set up protection')}
            callback={canManage ? edit : undefined}
            noAction={!canManage}
          />
        </CardContent>
      </Card>
    );
  }

  const store = stores.data?.find((item) => item.uuid === data.store);
  const targets = (data.profiles || []).map(
    (uuid) => profiles.data?.find((item) => item.uuid === uuid)?.name || uuid,
  );
  return (
    <>
      <Card className="mb-6">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle
            as="div"
            className="mb-0 flex flex-wrap items-center gap-2"
          >
            {translate('Protection')}
            <ProtectionStatusBadge policy={data} />
          </CardTitle>
          {/* As the Topology card's header: its actions in one menu. */}
          <ActionsMenu label={translate('Actions')} toggle="labeled">
            {canManage && (
              <ActionItem
                title={translate('Edit')}
                iconNode={<PencilSimpleIcon weight="bold" />}
                action={edit}
              />
            )}
            {canManage && <ShareStatusAction infosystem={infosystem} />}
            <ShowManifestAction infosystem={infosystem} />
          </ActionsMenu>
        </CardHeader>
        <CardContent>
          {!data.store && (
            <AlertItem
              variant="warning"
              className="mb-4"
              title={translate(
                'No package store is chosen: the infosystem cannot be backed up.',
              )}
            />
          )}
          <PropertyList variant="summary" data-testid="dr-policy-summary">
            <PropertyItem
              label={translate('Package store')}
              value={
                store
                  ? `${store.name} (${store.bucket})`
                  : // Its name comes with the stores: no bare uuid meanwhile.
                    data.store && stores.isLoading
                    ? translate('Loading…')
                    : data.store || undefined
              }
            />
            <PropertyItem
              label={translate('Restore targets')}
              value={propVal.list(targets)}
            />
            <PropertyItem
              label={translate('Last backup')}
              value={
                data.protection_status?.last_backup_at
                  ? formatRelative(data.protection_status.last_backup_at)
                  : translate('No backup yet')
              }
            />
            <PropertyItem
              label={translate('Last validation')}
              value={<LastValidationBadge policy={data} />}
            />
            <PropertyItem
              label={translate('Recovery point objective')}
              value={data.rpo || translate('None declared')}
            />
            <PropertyItem
              label={translate('Recovery time objective')}
              value={data.rto || translate('None declared')}
            />
            <PropertyItem
              label={translate('Consistency')}
              value={data.consistency && getConsistencyLabel(data.consistency)}
            />
            <PropertyItem
              label={translate('Executor')}
              value={data.executor && getExecutorLabel(data.executor)}
            />
            {(data.executor === 'agent' || data.dr_services?.length > 0) && (
              <PropertyItem
                label={translate('DR services')}
                value={
                  data.dr_services?.length ? (
                    <DrServicesSummary
                      policy={data}
                      infosystemUuid={infosystem.uuid}
                      canManageTeam={canManageTeam}
                    />
                  ) : (
                    translate('None in the team')
                  )
                }
              />
            )}
            {data.runbook && (
              <PropertyItem
                label={translate('Runbook')}
                value={translate(
                  'Now the manual "Runbook" gate of the recovery, on the Recovery tab.',
                )}
              />
            )}
          </PropertyList>
          {!data.dr_services?.length && (
            <DrServicesSummary
              policy={data}
              infosystemUuid={infosystem.uuid}
              canManageTeam={canManageTeam}
            />
          )}
        </CardContent>
      </Card>
      <ApplicationChecksTable
        infosystem={infosystem}
        policy={data}
        canManage={canManage}
      />
    </>
  );
};

const PREFLIGHT_EXPORT = {
  exportFields: () => [
    translate('Area'),
    translate('Field'),
    translate('Support'),
    translate('Verified'),
    translate('Why'),
  ],
  exportRow: (row: DrPreflightRow) => [
    row.area,
    row.item,
    getSupportLabel(row.support),
    row.status === 'declared' ? translate('No') : translate('Yes'),
    row.why,
  ],
};

const PreflightCard: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const report = useQuery({
    queryKey: [DR_QUERY_KEY, 'preflight', infosystem.uuid],
    queryFn: () =>
      infosystemsDrPreflightRetrieve({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
  });
  const [showAll, setShowAll] = useState(false);
  const data = report.data;
  const rows = useMemo(
    () =>
      (data?.rows || []).filter((row) => showAll || row.support !== 'faithful'),
    [data, showAll],
  );
  const loaded = useMemo(() => [data, showAll], [data, showAll]);
  const tableProps = useRowsTable<DrPreflightRow>(
    `InfosystemDrPreflight-${infosystem.uuid}`,
    rows,
    loaded,
    PREFLIGHT_EXPORT,
  );
  const columns = useMemo<Column<DrPreflightRow>[]>(
    () => [
      { title: translate('Area'), render: ({ row }) => <>{row.area}</> },
      { title: translate('Field'), render: ({ row }) => <>{row.item}</> },
      {
        title: translate('Support'),
        render: ({ row }) => (
          <Badge variant={SUPPORT_VARIANTS[row.support] || 'neutral'}>
            {getSupportLabel(row.support)}
            {row.status === 'declared' ? ' ~' : ''}
          </Badge>
        ),
      },
      { title: translate('Why'), render: ({ row }) => <>{row.why}</> },
    ],
    [],
  );
  if (report.isLoading) return <LoadingSpinner />;
  if (report.error || !data) return <LoadingErred loadData={report.refetch} />;
  return (
    <>
      <Card className="mb-4">
        <CardHeader>
          <CardTitle as="div" className="mb-0">
            {translate('Pre-flight report')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PropertyList variant="summary">
            <PropertyItem
              label={translate('Target')}
              value={data.target || translate('No restore target chosen')}
            />
            <PropertyItem
              label={translate('Blocking')}
              value={propVal.count(data.blocking)}
            />
            <PropertyItem
              label={translate('Degraded')}
              value={propVal.count(data.degraded)}
            />
            <PropertyItem
              label={translate('Dropped')}
              value={propVal.count(data.dropped)}
            />
            <PropertyItem
              label={translate('Declared but not verified')}
              value={propVal.count(data.unverified)}
            />
          </PropertyList>
        </CardContent>
      </Card>
      <Table<DrPreflightRow>
        {...tableProps}
        columns={columns}
        title={translate('Fields')}
        verboseName={translate('fields')}
        enableExport
        placeholderHasRetry={false}
        // The report is computed on each request: Refresh below asks again.
        hideRefresh
        emptyMessage={
          <span data-testid="dr-preflight-empty">
            {data.rows?.length
              ? translate(
                  'Every field is restored faithfully. Show every field to see them.',
                )
              : translate(
                  'The report has no field yet. Choose a restore target in the DR policy.',
                )}
          </span>
        }
        tableActions={
          <span className="inline-flex flex-wrap gap-2">
            {data.rows?.length ? (
              <BaseButton
                variant="secondary"
                size="lg"
                label={
                  showAll
                    ? translate('Show findings only')
                    : translate('Show every field')
                }
                onClick={() => setShowAll(!showAll)}
              />
            ) : null}
            <BaseButton
              variant="secondary"
              size="lg"
              label={translate('Refresh')}
              iconNode={<ArrowsClockwiseIcon weight="bold" />}
              onClick={() => report.refetch()}
              pending={report.isFetching}
            />
          </span>
        }
      />
      {rows.length > 0 && (
        <FormText>
          {translate(
            '~ marks a claim the target declares but no run has verified.',
          )}
        </FormText>
      )}
    </>
  );
};

const ManifestErrors: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const manifest = useQuery({
    queryKey: [DR_QUERY_KEY, 'manifest', infosystem.uuid],
    queryFn: () =>
      infosystemsDrManifestRetrieve({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
  });
  if (!manifest.data?.errors?.length) return null;
  return (
    <AlertItem
      variant="warning"
      type="floating"
      className="mb-4"
      title={translate('The infosystem cannot be backed up as it is:')}
      body={manifest.data.errors.join(' ')}
    />
  );
};

const PreflightTab: FC<{ infosystem: Infosystem }> = ({ infosystem }) => (
  <>
    <ManifestErrors infosystem={infosystem} />
    <PreflightCard infosystem={infosystem} />
  </>
);

const TAB_KEYS = [
  { key: 'protection' },
  { key: 'operations' },
  { key: 'validations' },
  { key: 'recovery' },
  { key: 'packages' },
  { key: 'preflight' },
];

/**
 * Disaster recovery of the infosystem, in tabs: how it is protected, its
 * operations, the stored packages, and what a restore target can honor.
 */
export const DrPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  const canManage = useCanManageInfosystems(
    infosystem?.customer,
    infosystem?.uuid,
  );
  const canRequest = useCanRequestDr(infosystem?.customer, infosystem?.uuid);
  const canManageTeam = canWriteInfosystems(
    useUser(),
    infosystem?.customer,
    PermissionEnum.CREATE_INFOSYSTEM_PERMISSION,
    infosystem?.uuid,
  );
  const validationCount = useValidationCount(infosystem?.uuid);
  useRefreshWhenOperationEnds(infosystem?.uuid);
  const { activeKey, handleSelect } = useUrlTab(TAB_KEYS, 'tab');
  // A link to an operation (?operation=<uuid>) opens its details, once.
  const { params } = useCurrentStateAndParams();
  const openOperation = useOpenOperation();
  const openedOperation = useRef<string>(undefined);
  const linkedOperation = params.operation as string | undefined;
  useEffect(() => {
    if (linkedOperation && openedOperation.current !== linkedOperation) {
      openedOperation.current = linkedOperation;
      openOperation(linkedOperation);
    }
  }, [linkedOperation, openOperation]);
  if (!infosystem) return null;
  return (
    <>
      <ActiveOperationBanner infosystem={infosystem} />
      <Tabs
        value={activeKey}
        onValueChange={handleSelect}
        listProps={{ className: 'mb-4' }}
        items={[
          {
            value: 'protection',
            title: translate('Protection'),
            content: (
              <ProtectionTab
                infosystem={infosystem}
                canManage={canManage}
                canManageTeam={canManageTeam}
              />
            ),
          },
          {
            value: 'operations',
            title: translate('Operations'),
            content: (
              <DrOperationsTable
                infosystem={infosystem}
                canManage={canRequest}
              />
            ),
          },
          {
            value: 'validations',
            title: translate('Validations'),
            count: validationCount.data,
            countLoading: validationCount.isLoading,
            content: (
              <ValidationsTable
                infosystem={infosystem}
                canRequest={canRequest}
              />
            ),
          },
          {
            value: 'recovery',
            title: translate('Recovery'),
            content: (
              <RecoveryTab
                infosystem={infosystem}
                canManage={canManage}
                canRequest={canRequest}
              />
            ),
          },
          {
            value: 'packages',
            title: translate('Packages'),
            content: <DrPackagesTable infosystem={infosystem} />,
          },
          {
            value: 'preflight',
            title: translate('Pre-flight'),
            content: <PreflightTab infosystem={infosystem} />,
          },
        ]}
      />
    </>
  );
};
