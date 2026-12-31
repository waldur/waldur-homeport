import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  proposalProposalsList,
  proposalProtectedCallsPanelsList,
  proposalProposalsFacetsList,
} from 'waldur-js-client';

import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
  getFieldLabel,
  trackOptions,
} from 'waldur-proposals';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { downloadFile } from '@/form/upload/FileDownloader';
import { translate } from '@/i18n';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { SelectFilter } from '@/table';
import { createFetcher } from '@/table/api';
import {
  ProposalProposalsFilter,
  selectProposalProposalsFilter,
  ProposalStatesOptions,
  ProposalProposalsFilterFormId,
} from '@/table/generated/ProposalProposalsFilter';
import Table from '@/table/Table';
import { TableFullExport } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

import { ArchivedCallContext, isCallArchived } from '../archivedCall';
import {
  ComplianceStatusBadge,
  formatComplianceStatus,
} from '../proposal/ComplianceStatusBadge';
import { ProposalRowActions } from '../proposal/ProposalRowActions';
import { ProposalStateBadge } from '../proposal/ProposalStateBadge';
import { ProposalExpandableRow } from '../round/proposals/ProposalExpandableRow';
import { Call } from '../types';
import { canExportCall, canUpdateCall } from '../utils';

import { BulkStepDecisionsButton } from './BulkStepDecisionsButton';
import { buildCallExportUrl } from './callExportUrl';
import { makeProposalsBulkActions } from './ProposalsBulkActions';
import { ProposalStepCell } from './ProposalStepCell';

// Counts what each filter can still take; see '@/table/facets'.
const proposalFacets = { fetch: proposalProposalsFacetsList };

interface CallProposalsListProps {
  call: Call;
}

export const CallProposalsList: FC<CallProposalsListProps> = ({ call }) => {
  const values = useFilterValues(`CallProposalsList-${call.uuid}`);

  const formFilters = useMemo(
    () => ({
      ...selectProposalProposalsFilter(values),
      ...(values?.evaluation_track
        ? { evaluation_track: values.evaluation_track.value }
        : {}),
    }),
    [values],
  );

  const filter = useMemo(
    () => ({
      call_uuid: call.uuid,
      ...formFilters,
    }),
    [call.uuid, formFilters],
  );

  const tableProps = useTable({
    table: `CallProposalsList-${call.uuid}`,
    syncFiltersToURL: true,
    filter,
    fetchData: createFetcher(proposalProposalsList),
    facets: proposalFacets,
    queryField: 'name',
  });

  // The panel column is for calls that route their proposals to panels, and
  // for those who may read them.
  const { data: hasPanels } = useQuery({
    queryKey: ['CallHasPanels', call.uuid],
    queryFn: () =>
      proposalProtectedCallsPanelsList({
        path: { uuid: call.uuid },
        query: { page_size: 1 },
      }).then(({ data }) => data.length > 0),
    retry: false,
    refetchOnWindowFocus: false,
  });

  // The track column and filter are for calls with a step assigning tracks.
  const { data: callSteps } = useQuery({
    queryKey: callWorkflowStepsKey(call.uuid),
    queryFn: () => fetchCallWorkflowSteps(call.uuid),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const tracks = useMemo(
    () =>
      trackOptions(
        callSteps?.find((step) => step.evaluation_tracks?.length)
          ?.evaluation_tracks,
      ),
    [callSteps],
  );

  const hasComplianceChecklist = Boolean(call.compliance_checklist);
  const labels = call.proposal_field_config?.labels;
  const user = useUser();
  const canExport = canExportCall(user, call);
  // The call's managers act on a selection of its proposals at once.
  const canActOnSelection = canUpdateCall(user, call);
  const canAssignReviewers = Boolean(
    hasPermission(user, {
      permission: PermissionEnum.MANAGE_PROPOSAL_REVIEW,
      scopeId: call.uuid,
      callOrganizerId: call.manager_uuid,
    }),
  );
  // As on the proposal's page (stepActions).
  const canCompleteSteps = Boolean(
    hasPermission(user, {
      permission: PermissionEnum.APPROVE_AND_REJECT_PROPOSALS,
      scopeId: call.uuid,
      callOrganizerId: call.manager_uuid,
    }),
  );
  const canExtendDeadlines = canCompleteSteps;
  const bulkActions = useMemo(
    () =>
      canActOnSelection
        ? makeProposalsBulkActions(call, {
            canCompleteSteps,
            canAssignReviewers,
            canExtendDeadlines,
            canExport,
            archived: isCallArchived(call),
          })
        : undefined,
    [
      canActOnSelection,
      call,
      canCompleteSteps,
      canAssignReviewers,
      canExtendDeadlines,
      canExport,
    ],
  );

  // Written by the server: it holds a column per requested offering component
  // and the review scores, none of which are columns in this table.
  const fullExport = useMemo<TableFullExport>(
    () => ({
      label: translate('Full report'),
      description: translate(
        'Every field, including the amount requested per offering component and the review scores. CSV or Excel, every page; the Excel workbook adds the answers to the questions asked of each resource request.',
      ),
      formats: ['csv', 'excel'],
      download: ({ query, signal, format }) => {
        const fileFormat = format === 'excel' ? 'xlsx' : 'csv';
        return downloadFile(
          buildCallExportUrl(
            call,
            'export-proposals',
            'proposal_state',
            formFilters,
            query,
            fileFormat,
          ),
          `${call.slug || call.uuid}-proposals.${fileFormat}`,
          signal,
        );
      },
    }),
    [call, formFilters],
  );

  return (
    <Table
      {...tableProps}
      id="proposals"
      columns={[
        {
          title: getFieldLabel('name', labels),
          render: ({ row }) => (
            <Link
              state="call-management.proposal-details"
              params={{
                proposal_uuid: row.uuid,
                uuid: call.customer_uuid,
              }}
              label={row.name}
            />
          ),
          copyField: (row) => row.name,
          keys: ['name', 'uuid'],
          id: 'name',
        },
        {
          title: translate('Applicant'),
          render: ({ row }) => <>{renderFieldOrDash(row.created_by_name)}</>,
          keys: ['created_by_name', 'created_by_uuid'],
          id: 'applicant',
          filter: 'applicant',
          inlineFilter: (row) => ({
            full_name: row.created_by_name,
            uuid: row.created_by_uuid,
          }),
        },
        {
          // The queue's reason for existing: which proposals are waiting on
          // this manager rather than on a reviewer or the applicant.
          title: translate('Step'),
          render: ({ row }) => (
            <ProposalStepCell callUuid={call.uuid} step={row.workflow_step} />
          ),
          keys: ['workflow_step', 'decision_held'],
          id: 'step',
        },
        ...(hasPanels
          ? [
              {
                title: getFieldLabel('panel', labels),
                render: ({ row }) => <>{renderFieldOrDash(row.panel_name)}</>,
                keys: ['panel_name', 'panel_uuid'],
                id: 'panel',
                filter: 'panel',
                inlineFilter: (row) =>
                  row.panel_uuid
                    ? { uuid: row.panel_uuid, name: row.panel_name }
                    : null,
              },
            ]
          : []),
        ...(tracks.length
          ? [
              {
                title: translate('Evaluation track'),
                render: ({ row }) => (
                  <>{renderFieldOrDash(row.evaluation_track_name)}</>
                ),
                keys: ['evaluation_track', 'evaluation_track_name'],
                id: 'evaluation_track',
                filter: 'evaluation_track',
                inlineFilter: (row) =>
                  tracks.find(
                    (track) => track.value === row.evaluation_track,
                  ) ?? null,
              },
            ]
          : []),
        // Round ID and Ending are properties of the round, identical on every
        // row inside one call, and between them they took the width that left
        // State clipped. They stay on the cross-call lists, where they vary.
        {
          title: translate('Created'),
          render: ({ row }) => <>{formatDateTime(row.created)}</>,
          keys: ['created'],
          orderField: 'created',
          id: 'created',
        },
        {
          title: translate('State'),
          render: ({ row }) => <ProposalStateBadge row={row} />,
          keys: ['state', 'decision_held'],
          orderField: 'state',
          id: 'state',
          filter: 'state',
          inlineFilter: (row) =>
            ProposalStatesOptions.filter((s) => s.value === row.state),
        },
        ...(hasComplianceChecklist
          ? [
              {
                title: translate('Application form'),
                render: ({ row }) => (
                  <ComplianceStatusBadge status={row.compliance_status} />
                ),
                keys: ['compliance_status'],
                id: 'compliance',
                export: (row) => formatComplianceStatus(row.compliance_status),
              },
            ]
          : []),
      ]}
      title={translate('Proposals')}
      // A narrower search keeps the selection's actions on the search's row.
      className="page-md:[&_.table-toolbar-search]:w-48"
      // Newest first: what just came in is on top. One call's rounds would
      // otherwise group them by deadline, the open round's last.
      initialSorting={{ field: 'created', mode: 'desc' }}
      hasQuery
      verboseName={translate('Proposals')}
      expandableRow={ProposalExpandableRow}
      enableMultiSelect={canActOnSelection}
      multiSelectActions={bulkActions}
      tableActions={
        canActOnSelection ? (
          <BulkStepDecisionsButton
            callUuid={call.uuid}
            refetch={tableProps.fetch}
          />
        ) : undefined
      }
      rowActions={({ row }) => (
        // The row actions read whether the call is archived from here.
        <ArchivedCallContext.Provider value={isCallArchived(call)}>
          <ProposalRowActions
            row={{
              ...row,
              call_uuid: call.uuid,
            }}
            refetch={tableProps.fetch}
          />
        </ArchivedCallContext.Provider>
      )}
      filters={
        <>
          <ProposalProposalsFilter
            callUuid={call.uuid}
            hideCall
            panelLabel={labels?.panel}
          />
          {tracks.length ? (
            <SelectFilter
              title={translate('Evaluation track')}
              name="evaluation_track"
              placeholder={translate('Evaluation track')}
              options={tracks}
              getValueLabel={(value) => value?.label}
              isClearable
            />
          ) : null}
        </>
      }
      formId={ProposalProposalsFilterFormId}
      enableExport
      fullExport={canExport ? fullExport : undefined}
    />
  );
};
