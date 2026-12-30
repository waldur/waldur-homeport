import { PencilSimpleIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import { FC, useEffect, useRef } from 'react';
import { formatRelative, translate } from 'waldur-i18n-runtime';
import { LoadingErred } from 'waldur-infosystem';
import { getConsistencyLabel } from 'waldur-infosystem/src/dr/labels';
import {
  useDrPolicy,
  useDrProfiles,
  useDrStores,
  useRefreshWhenOperationEnds,
} from 'waldur-infosystem/src/dr/queries';
import { InfosystemEnvironment } from 'waldur-js-client';
import { lazyComponent } from 'waldur-shell';
import { ActionsMenu } from 'waldur-table';
import {
  AlertItem,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingSpinner,
  MenuActionItem,
  NoResult,
  PropertyItem,
  PropertyList,
  Tabs,
  useModal,
} from 'waldur-ui';

import { Link } from '../links';
import { useRoute, useUrlTab } from '../router';
import {
  canWriteInfosystems,
  PermissionEnum,
  useCanManageInfosystems,
  useCanRequestDr,
  useCurrentInfosystem,
  useUser,
} from '../session';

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
  DrServicesSummary,
  formatObjective,
  ProtectionStatusBadge,
} from './protection';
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

/** A store or target, linked to the organization's settings when allowed. */
const SettingsLink: FC<{
  customer: string;
  enabled: boolean;
  children: string;
}> = ({ customer, enabled, children }) =>
  enabled ? (
    <Link state="organization-disaster-recovery" params={{ uuid: customer }}>
      {children}
    </Link>
  ) : (
    <>{children}</>
  );

/**
 * How the infosystem is protected: one policy per infosystem, so a summary
 * with an Edit action rather than a table, and a call to set it up while
 * there is none.
 */
const ProtectionTab: FC<{
  infosystem: InfosystemEnvironment;
  canManage: boolean;
  canManageTeam: boolean;
}> = ({ infosystem, canManage, canManageTeam }) => {
  const user = useUser();
  const { openDialog } = useModal();
  const policy = useDrPolicy(infosystem);
  const stores = useDrStores(infosystem.customer);
  const profiles = useDrProfiles(infosystem.customer);
  if (policy.isLoading) return <LoadingSpinner />;
  if (policy.error) return <LoadingErred loadData={() => policy.refetch()} />;
  const data = policy.data;
  const edit = () =>
    openDialog(DrPolicyDialog, {
      resolve: { infosystem, policy: data, canManageTeam },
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
  // The stores and targets are the organization's, set up on its page.
  const canEditSettings = canWriteInfosystems(user, infosystem.customer);
  const targets = (data.profiles || []).map(
    (uuid) => profiles.data?.find((item) => item.uuid === uuid)?.name || uuid,
  );
  return (
    <>
      <Card className="mb-4">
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
              <MenuActionItem
                label={translate('Edit')}
                iconNode={<PencilSimpleIcon weight="bold" />}
                action={edit}
              />
            )}
            {canManage && <ShareStatusAction infosystem={infosystem} />}
            <ShowManifestAction infosystem={infosystem} />
          </ActionsMenu>
        </CardHeader>
        <CardContent>
          {/* Both gaps stop every backup: one alert lists them. */}
          {!data.store && !data.dr_services?.length ? (
            <AlertItem
              variant="warning"
              type="floating"
              className="mb-4"
              title={translate('Backups cannot run')}
              body={
                <ul className="m-0 list-disc ps-5">
                  <li>{translate('No package store is chosen.')}</li>
                  <li>
                    {translate('No DR service is in the infosystem team.')}{' '}
                    {canManageTeam ? (
                      <Link
                        state="infosystem.manage"
                        params={{
                          infosystem_uuid: infosystem.uuid,
                          tab: 'team',
                        }}
                      >
                        {translate('Add a DR service')}
                      </Link>
                    ) : (
                      translate('Ask a manager of the infosystem to add one.')
                    )}
                  </li>
                </ul>
              }
            />
          ) : !data.store ? (
            <AlertItem
              variant="warning"
              type="floating"
              className="mb-4"
              title={translate(
                'No package store is chosen: the infosystem cannot be backed up.',
              )}
            />
          ) : !data.dr_services?.length ? (
            <DrServicesSummary
              policy={data}
              infosystemUuid={infosystem.uuid}
              canManageTeam={canManageTeam}
              className="mb-4"
            />
          ) : null}
          <PropertyList
            variant="summary"
            termWidth="lg"
            data-testid="dr-policy-summary"
          >
            <PropertyItem
              label={translate('Package store')}
              value={
                store ? (
                  <SettingsLink
                    customer={infosystem.customer}
                    enabled={canEditSettings}
                  >
                    {`${store.name} (${store.bucket})`}
                  </SettingsLink>
                ) : // Its name comes with the stores: no bare uuid meanwhile.
                data.store && stores.isLoading ? (
                  translate('Loading…')
                ) : (
                  data.store || undefined
                )
              }
            />
            <PropertyItem
              label={translate('Restore targets')}
              value={
                targets.length ? (
                  <SettingsLink
                    customer={infosystem.customer}
                    enabled={canEditSettings}
                  >
                    {targets.join(', ')}
                  </SettingsLink>
                ) : undefined
              }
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
              value={formatObjective(data.rpo) || translate('None declared')}
            />
            <PropertyItem
              label={translate('Recovery time objective')}
              value={formatObjective(data.rto) || translate('None declared')}
            />
            <PropertyItem
              label={translate('Consistency')}
              value={data.consistency && getConsistencyLabel(data.consistency)}
            />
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
          </PropertyList>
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

const TAB_KEYS = [
  { key: 'protection' },
  { key: 'operations' },
  { key: 'validations' },
  { key: 'recovery' },
  { key: 'packages' },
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
  const { params: search } = useRoute();
  const params = {
    tab: search.get('tab') ?? undefined,
    operation: search.get('operation') ?? undefined,
  };
  const { activeKey, handleSelect } = useUrlTab(TAB_KEYS, 'tab');
  // The pre-flight report is now part of the plans on the Recovery tab: an
  // old link to its tab lands there.
  const redirected = params.tab === 'preflight';
  useEffect(() => {
    if (redirected) handleSelect('recovery');
  }, [redirected, handleSelect]);
  // A link to an operation (?operation=<uuid>) opens its details, once.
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
            title: translate('DR operations'),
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
        ]}
      />
    </>
  );
};
