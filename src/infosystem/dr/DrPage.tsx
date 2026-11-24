import { PencilSimpleIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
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

import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useUrlTab } from '@/navigation/useUrlTab';
import { propVal } from '@/property/propertyFields';
import { SimpleTable } from '@/table/SimpleTable';

import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { DrOperationsTable } from './DrOperationsTable';
import { DrPackagesTable } from './DrPackagesTable';
import {
  DR_QUERY_KEY,
  getConsistencyLabel,
  getExecutorLabel,
  getSupportLabel,
  SUPPORT_VARIANTS,
} from './labels';
import {
  useDrPolicy,
  useDrProfiles,
  useDrStores,
  useOrganizationUsers,
} from './queries';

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
const ProtectionTab: FC<{ infosystem: Infosystem; canManage: boolean }> = ({
  infosystem,
  canManage,
}) => {
  const { openDialog } = useModal();
  const policy = useDrPolicy(infosystem);
  const stores = useDrStores(infosystem.customer);
  const profiles = useDrProfiles(infosystem.customer);
  const users = useOrganizationUsers(infosystem.customer);
  if (policy.isLoading) return <LoadingSpinner />;
  if (policy.error) return <LoadingErred loadData={() => policy.refetch()} />;
  const data = policy.data;
  const agentUserName = users.data?.find(
    (user) => user.uuid === data.agent_user,
  )?.full_name;
  const edit = () =>
    openDialog(DrPolicyDialog, {
      resolve: { infosystem, policy: data, agentUserName },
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
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle as="div" className="mb-0">
          {translate('Protection')}
        </CardTitle>
        {canManage && (
          <BaseButton
            variant="secondary"
            size="sm"
            label={translate('Edit')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            onClick={edit}
          />
        )}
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
                : data.store || undefined
            }
          />
          <PropertyItem
            label={translate('Restore targets')}
            value={propVal.list(targets)}
          />
          <PropertyItem
            label={translate('Recovery point objective')}
            value={data.rpo}
          />
          <PropertyItem
            label={translate('Recovery time objective')}
            value={data.rto}
          />
          <PropertyItem
            label={translate('Consistency')}
            value={data.consistency && getConsistencyLabel(data.consistency)}
          />
          <PropertyItem
            label={translate('Executor')}
            value={data.executor && getExecutorLabel(data.executor)}
          />
          {data.executor === 'agent' && (
            <PropertyItem
              label={translate('Agent user')}
              value={
                agentUserName ||
                (data.agent_user
                  ? translate('A user outside the organization team')
                  : undefined)
              }
            />
          )}
          <PropertyItem label={translate('Runbook')} value={data.runbook} />
        </PropertyList>
      </CardContent>
    </Card>
  );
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
  const rows = useMemo(
    () =>
      (report.data?.rows || []).filter(
        (row) => showAll || row.support !== 'faithful',
      ),
    [report.data, showAll],
  );
  const data = report.data;
  return (
    <Card className="mb-4">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle as="div" className="mb-0">
          {translate('Pre-flight report')}
        </CardTitle>
        {data && (
          <BaseButton
            variant="text-primary"
            size="sm"
            label={
              showAll
                ? translate('Show findings only')
                : translate('Show every field')
            }
            onClick={() => setShowAll(!showAll)}
          />
        )}
      </CardHeader>
      <CardContent>
        {data && (
          <PropertyList variant="summary" className="mb-4">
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
        )}
        <SimpleTable<DrPreflightRow>
          rows={rows}
          columns={[
            { title: translate('Area'), render: ({ row }) => row.area },
            { title: translate('Field'), render: ({ row }) => row.item },
            {
              title: translate('Support'),
              render: ({ row }) => (
                <Badge variant={SUPPORT_VARIANTS[row.support] || 'neutral'}>
                  {getSupportLabel(row.support)}
                  {row.status === 'declared' ? ' ~' : ''}
                </Badge>
              ),
            },
            { title: translate('Why'), render: ({ row }) => row.why },
          ]}
        />
        <FormText>
          {translate(
            '~ marks a claim the target declares but no run has verified.',
          )}
        </FormText>
      </CardContent>
    </Card>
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

/** A backup needs a saved policy with a package store. */
const OperationsTab: FC<{ infosystem: Infosystem; canManage: boolean }> = ({
  infosystem,
  canManage,
}) => {
  const policy = useDrPolicy(infosystem);
  return (
    <DrOperationsTable
      infosystem={infosystem}
      canManage={canManage}
      backupBlocker={
        policy.data?.store
          ? undefined
          : translate('Save a policy with a package store first.')
      }
    />
  );
};

const TAB_KEYS = [
  { key: 'protection' },
  { key: 'operations' },
  { key: 'packages' },
  { key: 'preflight' },
];

/**
 * Disaster recovery of the infosystem, in tabs: how it is protected, its
 * operations, the stored packages, and what a restore target can honor.
 */
export const DrPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  const canManage = useCanManageInfosystems(infosystem?.customer);
  const { activeKey, handleSelect } = useUrlTab(TAB_KEYS, 'tab');
  if (!infosystem) return null;
  return (
    <Tabs
      value={activeKey}
      onValueChange={handleSelect}
      listProps={{ className: 'mb-4' }}
      items={[
        {
          value: 'protection',
          title: translate('Protection'),
          content: (
            <ProtectionTab infosystem={infosystem} canManage={canManage} />
          ),
        },
        {
          value: 'operations',
          title: translate('Operations'),
          content: (
            <OperationsTab infosystem={infosystem} canManage={canManage} />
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
  );
};
