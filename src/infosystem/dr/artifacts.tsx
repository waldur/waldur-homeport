import { FC, useEffect, useMemo } from 'react';

import { Code, CopyButton, MiddleTruncate } from 'waldur-ui';

import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

export interface ArtifactRow {
  path: string;
  sizeBytes: number;
  sha256: string;
  format?: string;
  compression?: string;
  uncompressedSizeBytes?: number;
  /** Of the artifact before compression; `sha256` is of it as stored. */
  uncompressedSha256?: string;
}

const isCompressed = (row: ArtifactRow) =>
  Boolean(row.compression) && row.compression !== 'none';

/** The SHA-256 of the artifact itself: as stored when it is not compressed. */
const getRawSha256 = (row: ArtifactRow) =>
  row.uncompressedSha256 || (isCompressed(row) ? null : row.sha256);

/** The SHA-256 of the artifact as stored, when that differs from the raw one. */
const getCompressedSha256 = (row: ArtifactRow) =>
  isCompressed(row) ? row.sha256 : null;

/**
 * A checksum, shortened in the middle with the whole of it on hover, and a
 * button that copies it.
 */
export const Checksum: FC<{ value?: string | null; name: string }> = ({
  value,
  name,
}) =>
  value ? (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <Code className="min-w-0 text-xs" title={value}>
        <MiddleTruncate text={value} tailLength={8} />
      </Code>
      <CopyButton
        value={value}
        name={name}
        iconOnly
        label={translate('Copy {name}', { name })}
        copiedLabel={translate('Copied')}
      />
    </span>
  ) : (
    <>{renderFieldOrDash(null)}</>
  );

const EXPORT_FIELDS = () => [
  translate('Path'),
  translate('Format'),
  translate('Compression'),
  translate('Size (bytes)'),
  translate('SHA-256 (raw)'),
  translate('SHA-256 (compressed)'),
];

const exportArtifact = (row: ArtifactRow) => [
  row.path,
  row.format || '',
  row.compression || '',
  String(row.sizeBytes ?? ''),
  getRawSha256(row) || '',
  getCompressedSha256(row) || '',
];

/** The artifacts of a package, as the table of any other list. */
export const ArtifactsTable: FC<{
  packageUuid: string;
  rows: ArtifactRow[];
}> = ({ packageUuid, rows }) => {
  const fetchData = useMemo(
    () => createClientPaginatedFetcher(rows, { queryField: 'path' }),
    [rows],
  );
  const tableProps = useTable({
    table: `InfosystemDrPackageArtifacts-${packageUuid}`,
    fetchData,
    queryField: 'path',
    exportFields: EXPORT_FIELDS,
    exportRow: exportArtifact,
  });
  // The fetcher closes over the rows: fetch again when they change.
  useEffect(() => {
    tableProps.fetch();
  }, [rows]);
  const columns = useMemo<Column<ArtifactRow>[]>(
    () => [
      {
        title: translate('Path'),
        orderField: 'path',
        render: ({ row }) => <span className="break-all">{row.path}</span>,
      },
      {
        title: translate('Format'),
        render: ({ row }) => renderFieldOrDash(row.format),
      },
      {
        title: translate('Compression'),
        render: ({ row }) => renderFieldOrDash(row.compression),
      },
      {
        title: translate('Size'),
        orderField: 'sizeBytes',
        render: ({ row }) => formatFilesize(row.sizeBytes, 'B'),
      },
      {
        title: translate('SHA-256 (raw)'),
        render: ({ row }) => (
          <Checksum
            value={getRawSha256(row)}
            name={translate('SHA-256 of {path}', { path: row.path })}
          />
        ),
      },
      {
        title: translate('SHA-256 (compressed)'),
        render: ({ row }) => (
          <Checksum
            value={getCompressedSha256(row)}
            name={translate('compressed SHA-256 of {path}', { path: row.path })}
          />
        ),
      },
    ],
    [],
  );
  return (
    <Table<ArtifactRow>
      {...tableProps}
      columns={columns}
      title={translate('Artifacts')}
      verboseName={translate('artifacts')}
      hasQuery
      enableExport
      placeholderHasRetry={false}
    />
  );
};
