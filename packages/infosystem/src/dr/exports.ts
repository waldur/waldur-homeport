import { translate } from 'waldur-i18n-runtime';
import type { DrOperation, DrPackage } from 'waldur-js-client';

import { getOperationLabel, getStageLabel, getStateLabel } from './labels';

const text = (value: unknown) =>
  value === null || value === undefined ? '' : String(value);

export const getOperationExportFields = () => [
  translate('Operation'),
  translate('State'),
  translate('Stage'),
  translate('Progress (%)'),
  translate('Started by'),
  translate('Created'),
  translate('Finished'),
  translate('Elapsed (s)'),
];

export const exportOperationRow = (row: DrOperation) => [
  getOperationLabel(row.operation),
  getStateLabel(row.state),
  text(row.stage && getStageLabel(row.stage)),
  text(row.progress_percent),
  text(row.requested_by_name),
  text(row.created),
  text(row.finished_at),
  text(row.timing?.elapsed_seconds),
];

export const getPackageExportFields = () => [
  translate('Revision'),
  translate('Size (bytes)'),
  translate('Artifacts'),
  translate('Store'),
  translate('Created'),
  translate('Index SHA-256'),
];

export const exportPackageRow = (row: DrPackage) => [
  row.revision,
  text(row.size_bytes),
  text(row.artifacts_count),
  text(row.store_name),
  text(row.created),
  text(row.index_checksum),
];
