import type { Component, Dependency } from 'waldur-js-client';

import { translate } from '@/i18n';

import { getCriticalityLabel, getTypeLabel } from './topology/labels';
import {
  describeSelector,
  formatExpectedRange,
  getKindLabel,
  getRoleLabel,
} from './utils';

/*
 * What the export of each infosystem table writes: plain values, one column
 * per field, dates as the API gives them.
 */

const yesNo = (value: boolean) => (value ? translate('Yes') : translate('No'));

const text = (value: unknown) =>
  value === null || value === undefined ? '' : String(value);

export const getComponentExportFields = () => [
  translate('Name'),
  translate('Role'),
  translate('Kind'),
  translate('Resources from'),
  translate('Expected'),
  translate('Live bindings'),
  translate('Single point of failure'),
  translate('Description'),
];

export const exportComponentRow = (row: Component) => [
  row.name,
  getRoleLabel(row.role),
  getKindLabel(row.kind),
  row.kind === 'reference'
    ? text(row.referenced_component_name)
    : describeSelector(row.selector || undefined).join(', '),
  text(formatExpectedRange(row.expected_min, row.expected_max)),
  text(row.kind === 'reference' ? null : row.live_bindings_count),
  row.kind === 'bound' ? yesNo(row.live_bindings_count === 1) : '',
  text(row.description),
];

export const getDependencyExportFields = () => [
  translate('From'),
  translate('To'),
  translate('Port'),
  translate('Protocol'),
  translate('Type'),
  translate('Criticality'),
  translate('Status'),
];

export const exportDependencyRow = (row: Dependency) => [
  row.from_component_name,
  row.to_component_name,
  text(row.port),
  text(row.protocol),
  getTypeLabel(row.type || 'depends_on'),
  getCriticalityLabel(row.criticality || 'hard'),
  row.confirmed ? translate('Confirmed') : translate('Suggestion'),
];

// Shared with the micro-apps (waldur-infosystem).
export {
  exportOperationRow,
  exportPackageRow,
  getOperationExportFields,
  getPackageExportFields,
} from 'waldur-infosystem/src/dr/exports';
