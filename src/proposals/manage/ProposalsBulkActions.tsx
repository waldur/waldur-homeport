import {
  ArrowBendUpLeftIcon,
  CalendarPlusIcon,
  ChatTextIcon,
  CheckSquareIcon,
  EnvelopeSimpleIcon,
  FileCsvIcon,
  FileXlsIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';
import { Proposal } from 'waldur-js-client';

import { ButtonSize, Menu } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { downloadFile } from '@/form/upload/FileDownloader';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';

import { Call } from '../types';

import { buildCallExportUrl } from './callExportUrl';
import { isAtReview, useResponseSteps } from './openResponse';
import { ExportFileFormat } from './panelExportUrl';

const NotifyProposalsDialog = lazyComponent(() =>
  import('./NotifyProposalsDialog').then((module) => ({
    default: module.NotifyProposalsDialog,
  })),
);

const DecideProposalStepsDialog = lazyComponent(() =>
  import('./DecideProposalStepsDialog').then((module) => ({
    default: module.DecideProposalStepsDialog,
  })),
);

const ExtendContributionsDialog = lazyComponent(() =>
  import('./ExtendContributionsDialog').then((module) => ({
    default: module.ExtendContributionsDialog,
  })),
);

const OpenResponseDialog = lazyComponent(() =>
  import('./OpenResponseDialog').then((module) => ({
    default: module.OpenResponseDialog,
  })),
);

const CreateManualAssignmentDialog = lazyComponent(() =>
  import('../assignments/CreateManualAssignmentDialog').then((module) => ({
    default: module.CreateManualAssignmentDialog,
  })),
);

interface BulkOptions {
  /** May complete the steps of the call's proposals. */
  canCompleteSteps: boolean;
  /** May assign reviewers to the call's proposals. */
  canAssignReviewers: boolean;
  /** May give an evaluator more time on the call's proposals. */
  canExtendDeadlines: boolean;
  /** May download the call's exports. */
  canExport: boolean;
  /** The call is archived: its proposals are read-only, so no step is
   * decided, no reviewer assigned and no deadline moved; messages and
   * exports remain. */
  archived?: boolean;
}

/** What a call manager can do to the selected proposals of a call at once. */
export const makeProposalsBulkActions =
  (
    call: Pick<Call, 'uuid' | 'url' | 'slug'>,
    {
      canCompleteSteps,
      canAssignReviewers,
      canExtendDeadlines,
      canExport,
      archived,
    }: BulkOptions,
  ): FC<{ rows: Proposal[]; refetch: () => void; size?: ButtonSize }> =>
  ({ rows, refetch, size = 'lg' }) => {
    const { openDialog } = useModal();
    const { showErrorResponse } = useNotify();
    const responseSteps = useResponseSteps(call.uuid);
    const count = rows.length;
    const anyAtReview = rows.some(isAtReview);
    const proposalUuids = rows.map((row) => row.uuid);
    const exportSelection = (
      action: 'export-proposals' | 'export-reviews',
      stateParameter: 'proposal_state' | 'review_state',
      suffix: string,
      fileFormat: ExportFileFormat = 'csv',
    ) =>
      downloadFile(
        buildCallExportUrl(
          call,
          action,
          stateParameter,
          { proposal_uuids: proposalUuids },
          undefined,
          fileFormat,
        ),
        `${call.slug || call.uuid}-${suffix}.${fileFormat}`,
      ).catch((e) => showErrorResponse(e, translate('Unable to export.')));
    return (
      <Menu>
        <Menu.TriggerButton variant="primary" size={size}>
          {translate('All actions')}
        </Menu.TriggerButton>
        <Menu.Content look="actions" side="bottom">
          {!archived && (
            <Menu.Item
              icon={<CheckSquareIcon weight="bold" />}
              disabled={count === 0}
              onSelect={() =>
                openDialog(DecideProposalStepsDialog, {
                  resolve: { callUuid: call.uuid, proposals: rows, refetch },
                })
              }
            >
              {translate('Decide a step')}
            </Menu.Item>
          )}
          {canCompleteSteps && responseSteps && anyAtReview && !archived && (
            <Menu.Item
              icon={<ArrowBendUpLeftIcon weight="bold" />}
              onSelect={() =>
                openDialog(OpenResponseDialog, {
                  resolve: {
                    callUuid: call.uuid,
                    steps: responseSteps,
                    proposals: rows,
                    refetch,
                  },
                })
              }
            >
              {translate('Open {step}', { step: responseSteps.response.name })}
            </Menu.Item>
          )}
          {canAssignReviewers && !archived && (
            <Menu.Item
              icon={<ChatTextIcon weight="bold" />}
              disabled={count === 0}
              onSelect={() =>
                openDialog(CreateManualAssignmentDialog, {
                  resolve: { call, refetch, initialProposals: rows },
                  size: 'md',
                })
              }
            >
              {translate('Assign a reviewer')}
            </Menu.Item>
          )}
          {canExtendDeadlines && !archived && (
            <Menu.Item
              icon={<CalendarPlusIcon weight="bold" />}
              disabled={count === 0}
              onSelect={() =>
                openDialog(ExtendContributionsDialog, {
                  resolve: { callUuid: call.uuid, proposals: rows, refetch },
                  size: 'lg',
                })
              }
            >
              {translate('Extend an evaluator’s deadline')}
            </Menu.Item>
          )}
          <Menu.Item
            icon={<EnvelopeSimpleIcon weight="bold" />}
            disabled={count === 0}
            onSelect={() =>
              openDialog(NotifyProposalsDialog, {
                resolve: { callUuid: call.uuid, proposalUuids, refetch },
              })
            }
          >
            {translate('Message applicants or reviewers')}
          </Menu.Item>
          {canExport && (
            <>
              <Menu.Item
                icon={<FileCsvIcon weight="bold" />}
                disabled={count === 0}
                onSelect={() =>
                  exportSelection(
                    'export-proposals',
                    'proposal_state',
                    'selected-proposals',
                  )
                }
              >
                {translate('Export the proposals (CSV)')}
              </Menu.Item>
              {/* The workbook adds the answers to the questions asked of
                  each resource request, which the CSV leaves out. */}
              <Menu.Item
                icon={<FileXlsIcon weight="bold" />}
                disabled={count === 0}
                onSelect={() =>
                  exportSelection(
                    'export-proposals',
                    'proposal_state',
                    'selected-proposals',
                    'xlsx',
                  )
                }
              >
                {translate('Export the proposals (Excel)')}
              </Menu.Item>
              <Menu.Item
                icon={<FileCsvIcon weight="bold" />}
                disabled={count === 0}
                onSelect={() =>
                  exportSelection(
                    'export-reviews',
                    'review_state',
                    'selected-reviews',
                  )
                }
              >
                {translate('Export their reviews (CSV)')}
              </Menu.Item>
            </>
          )}
        </Menu.Content>
      </Menu>
    );
  };
