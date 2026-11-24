import { ArchiveIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo, useState } from 'react';
import {
  DrOperation,
  DrPackage,
  DrPolicy,
  DrPreflightRow,
  Infosystem,
  infosystemDrOperationsList,
  infosystemDrPackagesList,
  infosystemDrPackagesRetrieve,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemsDrManifestRetrieve,
  infosystemsDrOperation,
  infosystemsDrPolicyRetrieve,
  infosystemsDrPolicyUpdate,
  infosystemsDrPreflightRetrieve,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BadgeVariant,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Code,
  FormField,
  FormLabel,
  FormText,
  Input,
  NativeSelect,
  NoResult,
  Progress,
  PropertyItem,
  PropertyList,
  Textarea,
} from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';
import { SimpleTable } from '@/table/SimpleTable';
import { renderFieldOrDash } from '@/table/utils';

import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

const DR_QUERY_KEY = 'InfosystemDR';
const ACTIVE_STATES = ['PENDING', 'RUNNING', 'WAITING_INPUT'];

export const SUPPORT_VARIANTS: Record<string, BadgeVariant> = {
  faithful: 'success',
  degraded: 'warning',
  dropped: 'neutral',
  unsupported: 'danger',
  unknown: 'neutral',
};

const STATE_VARIANTS: Record<string, BadgeVariant> = {
  PENDING: 'neutral',
  RUNNING: 'info',
  WAITING_INPUT: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  ABORTED: 'neutral',
};

const getSupportLabel = (support: string) =>
  ({
    faithful: translate('Faithful'),
    degraded: translate('Degraded'),
    dropped: translate('Dropped'),
    unsupported: translate('Unsupported'),
    unknown: translate('Unknown'),
  })[support] ?? support;

const getStateLabel = (state: string) =>
  ({
    PENDING: translate('Pending'),
    RUNNING: translate('Running'),
    WAITING_INPUT: translate('Waiting for input'),
    COMPLETED: translate('Completed'),
    FAILED: translate('Failed'),
    ABORTED: translate('Aborted'),
  })[state] ?? state;

const getOperationLabel = (operation: string) =>
  ({
    backup: translate('Backup'),
    validate: translate('Validate'),
    recover: translate('Recover'),
    prune: translate('Prune'),
    abort: translate('Abort'),
  })[operation] ?? operation;

/** The policy as the form edits it: the selects hold uuids. */
interface PolicyValues {
  store: string;
  profile: string;
  rpo: string;
  rto: string;
  consistency: string;
  runbook: string;
}

const toValues = (policy?: DrPolicy): PolicyValues => ({
  store: policy?.store || '',
  profile: policy?.profiles?.[0] || '',
  rpo: policy?.rpo || '',
  rto: policy?.rto || '',
  consistency: policy?.consistency || 'crash',
  runbook: policy?.runbook || '',
});

const PolicyCard: FC<{ infosystem: Infosystem; canManage: boolean }> = ({
  infosystem,
  canManage,
}) => {
  const policy = useQuery({
    queryKey: [DR_QUERY_KEY, 'policy', infosystem.uuid],
    queryFn: () =>
      infosystemsDrPolicyRetrieve({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
  });
  const stores = useQuery({
    queryKey: [DR_QUERY_KEY, 'stores', infosystem.customer],
    queryFn: () =>
      infosystemDrStoresList({
        query: { customer_uuid: infosystem.customer, page_size: 100 },
      }).then((response) => response.data),
  });
  const profiles = useQuery({
    queryKey: [DR_QUERY_KEY, 'profiles', infosystem.customer],
    queryFn: () =>
      infosystemDrProfilesList({
        query: { customer_uuid: infosystem.customer, page_size: 100 },
      }).then((response) => response.data),
  });
  const [values, setValues] = useState<PolicyValues>(toValues());
  useEffect(() => {
    if (policy.data) setValues(toValues(policy.data));
  }, [policy.data]);
  const set = (key: keyof PolicyValues) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const save = useManagedMutation({
    mutationFn: () =>
      infosystemsDrPolicyUpdate({
        path: { uuid: infosystem.uuid },
        body: {
          store: values.store || null,
          profiles: values.profile ? [values.profile] : [],
          rpo: values.rpo,
          rto: values.rto,
          consistency: values.consistency as DrPolicy['consistency'],
          runbook: values.runbook,
        },
      }),
    successMessage: translate('The DR policy has been saved.'),
    errorMessage: translate('Unable to save the DR policy.'),
    closeModal: false,
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });
  const backup = useManagedMutation({
    mutationFn: () =>
      infosystemsDrOperation({
        path: { uuid: infosystem.uuid },
        body: { operation: 'backup' },
      }),
    successMessage: translate('The backup has been started.'),
    errorMessage: translate('Unable to start the backup.'),
    closeModal: false,
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });

  const disabled = !canManage || save.isPending;
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle as="div" className="mb-0">
          {translate('Protection')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {stores.data?.length === 0 && (
          <AlertItem
            variant="info"
            type="floating"
            title={translate(
              'The organization has no package store yet. Add one to back up this infosystem.',
            )}
          />
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
          <FormField controlId="dr-store">
            <FormLabel>{translate('Package store')}</FormLabel>
            <NativeSelect
              id="dr-store"
              value={values.store}
              disabled={disabled}
              onChange={(event) => set('store')(event.target.value)}
            >
              <option value="">{translate('None')}</option>
              {(stores.data || []).map((store) => (
                <option key={store.uuid} value={store.uuid}>
                  {store.name} ({store.bucket})
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField controlId="dr-profile">
            <FormLabel>{translate('Restore target')}</FormLabel>
            <NativeSelect
              id="dr-profile"
              value={values.profile}
              disabled={disabled}
              onChange={(event) => set('profile')(event.target.value)}
            >
              <option value="">{translate('None')}</option>
              {(profiles.data || []).map((profile) => (
                <option key={profile.uuid} value={profile.uuid}>
                  {profile.name}
                </option>
              ))}
            </NativeSelect>
            <FormText>
              {translate(
                'Its capability descriptor says what a restore there can honour.',
              )}
            </FormText>
          </FormField>
          <FormField controlId="dr-rpo">
            <FormLabel>{translate('Recovery point objective')}</FormLabel>
            <Input
              id="dr-rpo"
              value={values.rpo}
              placeholder="24h"
              disabled={disabled}
              onChange={(event) => set('rpo')(event.target.value)}
            />
          </FormField>
          <FormField controlId="dr-rto">
            <FormLabel>{translate('Recovery time objective')}</FormLabel>
            <Input
              id="dr-rto"
              value={values.rto}
              placeholder="8h"
              disabled={disabled}
              onChange={(event) => set('rto')(event.target.value)}
            />
          </FormField>
          <FormField controlId="dr-consistency">
            <FormLabel>{translate('Consistency')}</FormLabel>
            <NativeSelect
              id="dr-consistency"
              value={values.consistency}
              disabled={disabled}
              onChange={(event) => set('consistency')(event.target.value)}
            >
              <option value="crash">
                {translate('Crash-consistent: snapshots while running')}
              </option>
              <option value="quiesced">
                {translate('Quiesced: power the VMs off for the snapshots')}
              </option>
            </NativeSelect>
          </FormField>
        </div>
        <FormField controlId="dr-runbook" className="mt-4">
          <FormLabel>{translate('Runbook')}</FormLabel>
          <Textarea
            id="dr-runbook"
            rows={3}
            value={values.runbook}
            disabled={disabled}
            onChange={(event) => set('runbook')(event.target.value)}
          />
          <FormText>
            {translate(
              'Shown to the operator when a restore waits for a manual step.',
            )}
          </FormText>
        </FormField>
        {canManage && (
          <div className="mt-5 flex flex-wrap gap-2">
            <BaseButton
              variant="primary"
              label={translate('Save')}
              onClick={() => save.mutate(undefined)}
              disabled={save.isPending}
              disabledReason={
                save.isPending ? translate('Saving...') : undefined
              }
            />
            <BaseButton
              variant="tertiary"
              label={translate('Back up now')}
              iconNode={<ArchiveIcon weight="bold" />}
              onClick={() => backup.mutate(undefined)}
              disabled={!policy.data?.store || backup.isPending}
              disabledReason={
                !policy.data?.store
                  ? translate('Save a policy with a package store first.')
                  : translate('Starting...')
              }
            />
          </div>
        )}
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

const OperationsCard: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const operations = useQuery({
    queryKey: [DR_QUERY_KEY, 'operations', infosystem.uuid],
    queryFn: () =>
      infosystemDrOperationsList({
        query: { infosystem_uuid: infosystem.uuid, page_size: 20 },
      }).then((response) => response.data),
    // Follow a running operation; stop polling once none is.
    refetchInterval: (query) =>
      (query.state.data || []).some((row) => ACTIVE_STATES.includes(row.state))
        ? 10000
        : false,
  });
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle as="div" className="mb-0">
          {translate('Operations')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {operations.data?.length === 0 ? (
          <NoResult
            title={translate('No DR operation yet')}
            message={translate('Back up the infosystem to start.')}
            noAction
          />
        ) : (
          <SimpleTable<DrOperation>
            rows={operations.data || []}
            columns={[
              {
                title: translate('Operation'),
                render: ({ row }) => getOperationLabel(row.operation),
              },
              {
                title: translate('State'),
                render: ({ row }) => (
                  <Badge variant={STATE_VARIANTS[row.state] || 'neutral'}>
                    {getStateLabel(row.state)}
                  </Badge>
                ),
              },
              {
                title: translate('Stage'),
                render: ({ row }) => renderFieldOrDash(row.stage),
              },
              {
                title: translate('Progress'),
                render: ({ row }) => (
                  <Progress
                    value={row.progress_percent}
                    label={`${row.progress_percent}%`}
                    variant={row.state === 'FAILED' ? 'danger' : 'primary'}
                  />
                ),
              },
              {
                title: translate('Reason'),
                render: ({ row }) => renderFieldOrDash(row.reason_code),
              },
              {
                title: translate('Started by'),
                render: ({ row }) => renderFieldOrDash(row.requested_by_name),
              },
              {
                title: translate('Created'),
                render: ({ row }) => formatDateTime(row.created),
              },
            ]}
          />
        )}
      </CardContent>
    </Card>
  );
};

interface ArtifactRow {
  path: string;
  sizeBytes: number;
  sha256: string;
  format?: string;
  compression?: string;
  uncompressedSizeBytes?: number;
}

const PackageDetails: FC<{ uuid: string }> = ({ uuid }) => {
  const detail = useQuery({
    queryKey: [DR_QUERY_KEY, 'package', uuid],
    queryFn: () =>
      infosystemDrPackagesRetrieve({ path: { uuid } }).then(
        (response) => response.data,
      ),
  });
  const [showManifest, setShowManifest] = useState(false);
  if (!detail.data) return null;
  const index = (detail.data.index || {}) as Record<string, any>;
  const artifacts: ArtifactRow[] = Object.entries(
    (index.artifacts || {}) as Record<string, Omit<ArtifactRow, 'path'>>,
  ).map(([path, entry]) => ({ path, ...entry }));
  return (
    <div className="flex flex-col gap-4" data-testid="dr-package-details">
      <PropertyList variant="summary">
        <PropertyItem
          label={translate('Package format')}
          value={detail.data.package_format_version}
        />
        <PropertyItem
          label={translate('Capture')}
          value={propVal.list(
            [index.capture?.mode, index.capture?.method].filter(Boolean),
          )}
        />
        <PropertyItem
          label={translate('Encryption')}
          value={index.encryption?.mode}
        />
        <PropertyItem
          label={translate('Index checksum')}
          value={propVal.code(detail.data.index_checksum)}
        />
      </PropertyList>
      <SimpleTable<ArtifactRow>
        rows={artifacts}
        columns={[
          { title: translate('Artifact'), render: ({ row }) => row.path },
          {
            title: translate('Size'),
            render: ({ row }) => formatFilesize(row.sizeBytes, 'B'),
          },
          {
            title: translate('Uncompressed'),
            render: ({ row }) =>
              row.uncompressedSizeBytes
                ? formatFilesize(row.uncompressedSizeBytes, 'B')
                : renderFieldOrDash(null),
          },
          {
            title: translate('Encoding'),
            render: ({ row }) =>
              [row.format, row.compression].filter(Boolean).join(', '),
          },
          {
            title: translate('SHA-256'),
            render: ({ row }) => (
              <Code className="text-xs break-all">{row.sha256}</Code>
            ),
          },
        ]}
      />
      <div>
        <BaseButton
          variant="text-primary"
          size="sm"
          label={
            showManifest
              ? translate('Hide the manifest')
              : translate('Show the manifest')
          }
          onClick={() => setShowManifest(!showManifest)}
        />
        {showManifest && (
          <pre
            className="mt-2 max-h-96 overflow-auto bg-tertiary p-3 text-xs"
            data-testid="dr-package-manifest"
          >
            {JSON.stringify(detail.data.manifest, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
};

const PackagesCard: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const packages = useQuery({
    queryKey: [DR_QUERY_KEY, 'packages', infosystem.uuid],
    queryFn: () =>
      infosystemDrPackagesList({
        query: { infosystem_uuid: infosystem.uuid, page_size: 50 },
      }).then((response) => response.data),
  });
  const [selected, setSelected] = useState<string>();
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle as="div" className="mb-0">
          {translate('Packages')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {packages.data?.length === 0 ? (
          <NoResult
            title={translate('No package yet')}
            message={translate('A finished backup stores one here.')}
            noAction
          />
        ) : (
          <SimpleTable<DrPackage>
            rows={packages.data || []}
            columns={[
              {
                title: translate('Revision'),
                render: ({ row }) => row.revision,
              },
              {
                title: translate('Size'),
                render: ({ row }) => formatFilesize(row.size_bytes, 'B'),
              },
              {
                title: translate('Artifacts'),
                render: ({ row }) => row.artifacts_count,
              },
              {
                title: translate('Store'),
                render: ({ row }) => renderFieldOrDash(row.store_name),
              },
              {
                title: translate('Created'),
                render: ({ row }) => formatDateTime(row.created),
              },
              {
                title: '',
                render: ({ row }) => (
                  <BaseButton
                    variant="text-primary"
                    size="sm"
                    label={
                      selected === row.uuid
                        ? translate('Close')
                        : translate('Browse')
                    }
                    onClick={() =>
                      setSelected(selected === row.uuid ? undefined : row.uuid)
                    }
                  />
                ),
              },
            ]}
          />
        )}
        {selected && <PackageDetails uuid={selected} />}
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

/** Disaster recovery of the infosystem: how it is protected, what a
 * restore target can honour, the operations, and the stored packages. */
export const DrPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  const canManage = useCanManageInfosystems(infosystem?.customer);
  if (!infosystem) return null;
  return (
    <>
      <ManifestErrors infosystem={infosystem} />
      <PolicyCard infosystem={infosystem} canManage={canManage} />
      <OperationsCard infosystem={infosystem} />
      <PackagesCard infosystem={infosystem} />
      <PreflightCard infosystem={infosystem} />
    </>
  );
};
