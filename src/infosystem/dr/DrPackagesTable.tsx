import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import {
  DrPackage,
  Infosystem,
  infosystemDrPackagesList,
  infosystemDrPackagesRetrieve,
} from 'waldur-js-client';

import { BaseButton, Code, PropertyItem, PropertyList } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { createFetcher } from '@/table/api';
import { SimpleTable } from '@/table/SimpleTable';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { exportPackageRow, getPackageExportFields } from '../exports';

import { DR_QUERY_KEY } from './labels';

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
export const DrPackagesTable: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const filter = useMemo(
    () => ({ infosystem_uuid: infosystem.uuid }),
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
      emptyMessage={translate('A finished backup stores a package here.')}
      expandableRow={({ row }) => (
        <div className="p-4">
          <PackageDetails uuid={row.uuid} />
        </div>
      )}
    />
  );
};
