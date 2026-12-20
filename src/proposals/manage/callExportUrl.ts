import { Call } from '../types';

import { ExportFileFormat } from './panelExportUrl';

/** `organization_uuid` is absent on purpose: one call's proposals all share a
 * managing organisation, so it cannot discriminate here. */
export interface CallExportFilter {
  round_uuid?: string;
  state?: string[];
  created_by_uuid?: string;
  reviewer_uuid?: string;
  proposal_uuid?: string;
  /** Proposals selected in the list: the export covers these alone. */
  proposal_uuids?: string[];
}

const UUID_FILTERS = [
  'round_uuid',
  'created_by_uuid',
  'reviewer_uuid',
  'proposal_uuid',
] as const;

/** State and name go out prefixed: the endpoint resolves the call through the
 * call list's filterset, which would read a bare `state` or `name` as its own.
 * An xlsx export of the proposals adds a Resource requests sheet when the
 * call's offerings ask questions of each request. */
export const buildCallExportUrl = (
  call: Pick<Call, 'url'>,
  action: 'export-proposals' | 'export-reviews',
  stateParameter: 'proposal_state' | 'review_state',
  filter?: CallExportFilter,
  search?: string,
  fileFormat: ExportFileFormat = 'csv',
): string => {
  const query = new URLSearchParams();
  UUID_FILTERS.filter((key) => filter?.[key]).forEach((key) =>
    query.set(key, filter[key] as string),
  );
  filter?.proposal_uuids?.forEach((uuid) =>
    query.append('proposal_uuid', uuid),
  );
  filter?.state?.forEach((state) => query.append(stateParameter, state));
  if (search) {
    query.set('proposal_name', search);
  }
  // csv is the endpoint's default; say so only for the workbook.
  if (fileFormat === 'xlsx') {
    query.set('file_format', 'xlsx');
  }
  const queryString = query.toString();
  return `${call.url}${action}/${queryString ? `?${queryString}` : ''}`;
};
