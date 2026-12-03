import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import {
  DrPackage,
  InfosystemEnvironment,
  infosystemDrPackagesList,
  infosystemDrPackagesRetrieve,
} from 'waldur-js-client';

import {
  BaseButton,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Code,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { exportPackageRow, getPackageExportFields } from '../exports';

import { ArtifactRow, ArtifactsTable, Checksum } from './artifacts';
import { DR_QUERY_KEY, getCaptureModeLabel } from './labels';
import { getEncryptionLabel } from './settings/StoreWizard';

const PackageDetails: FC<{ uuid: string }> = ({ uuid }) => {
  const detail = useQuery({
    queryKey: [DR_QUERY_KEY, 'package', uuid],
    queryFn: () =>
      infosystemDrPackagesRetrieve({ path: { uuid } }).then(
        (response) => response.data,
      ),
  });
  const [showManifest, setShowManifest] = useState(false);
  if (detail.error) return <LoadingErred loadData={detail.refetch} />;
  if (!detail.data) return <LoadingSpinner />;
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
          value={
            index.capture?.mode || index.capture?.method ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                {index.capture?.mode && getCaptureModeLabel(index.capture.mode)}
                {index.capture?.method && (
                  <Code className="text-xs">{index.capture.method}</Code>
                )}
              </span>
            ) : null
          }
        />
        <PropertyItem
          label={translate('Encryption')}
          value={
            index.encryption?.mode && getEncryptionLabel(index.encryption.mode)
          }
        />
        <PropertyItem
          label={translate('Index SHA-256')}
          tooltip={translate(
            "SHA-256 of index.json, which lists every artifact's own SHA-256; verify with sha256sum.",
          )}
          value={
            <Checksum
              value={detail.data.index_checksum}
              name={translate('index SHA-256')}
            />
          }
        />
      </PropertyList>
      <ArtifactsTable packageUuid={uuid} rows={artifacts} />
      <Collapsible open={showManifest} onOpenChange={setShowManifest}>
        <CollapsibleTrigger asChild>
          <BaseButton
            variant="text-primary"
            size="sm"
            label={
              showManifest
                ? translate('Hide the manifest')
                : translate('Show the manifest')
            }
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <pre
            className="mt-2 max-h-96 overflow-auto bg-tertiary p-3 text-xs"
            data-testid="dr-package-manifest"
          >
            {JSON.stringify(detail.data.manifest, null, 2)}
          </pre>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};

const getColumns = (): Column<DrPackage>[] => [
  { title: translate('Revision'), render: ({ row }) => row.revision },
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
];

/** The stored packages of the infosystem; a row opens to what it holds. */
export const DrPackagesTable: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const filter = useMemo(
    () => ({ environment_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemDrPackages-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemDrPackagesList),
    filter,
    exportFields: getPackageExportFields,
    exportRow: exportPackageRow,
  });
  const columns = useMemo(getColumns, []);
  return (
    <Table<DrPackage>
      {...tableProps}
      columns={columns}
      enableExport
      title={translate('Packages')}
      verboseName={translate('packages')}
      placeholderHasRetry={false}
      emptyMessage={
        <span data-testid="dr-packages-empty">
          {translate('A finished backup stores a package here.')}{' '}
          <Link
            state="infosystem.dr"
            params={{ infosystem_uuid: infosystem.uuid, tab: 'operations' }}
          >
            {translate('Back up now')}
          </Link>
        </span>
      }
      expandableRow={({ row }) => (
        <div className="p-4">
          <PackageDetails uuid={row.uuid} />
        </div>
      )}
    />
  );
};
