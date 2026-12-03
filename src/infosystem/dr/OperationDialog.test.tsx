import { screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrGatesList,
  infosystemDrOperationsCommandRetrieve,
  infosystemDrOperationsRetrieve,
  infosystemDrPackagesList,
  infosystemDrValidationsList,
  infosystemEnvironmentsListUsersList,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { OperationDialog } from './OperationDialog';

const operation = (overrides: object) => ({
  uuid: 'op-1',
  environment: 'is-1',
  operation: 'backup',
  state: 'COMPLETED',
  stage: '',
  progress_percent: 100,
  reason_code: '',
  requested_by_name: 'Rita Requester',
  requested_by_uuid: 'u-rita',
  created: '2026-11-25T03:50:00Z',
  finished_at: '2026-11-25T04:10:00Z',
  progress_detail: null,
  timing: { stages: [], artifacts: [] },
  gates: [],
  ...overrides,
});

const gateRun = (overrides: object) => ({
  uuid: 'run-1',
  gate: 'g-release',
  title: 'Release for recovery',
  kind: 'approval',
  position: 'before-transfer',
  instructions: '',
  state: 'pending',
  opened_at: '2026-11-25T04:00:00Z',
  deadline: '2026-11-26T04:00:00Z',
  cleared_at: null,
  waited_seconds: 60,
  timeout_seconds: 3600,
  approvals_given: 1,
  approvals_required: 2,
  approvers: ['Alice Approver'],
  confirmations: [],
  owner_role: '',
  completed_by: '',
  you: { can_act: true, secrets: [], reason: '' },
  ...overrides,
});

const renderDialog = (op: object) => {
  vi.mocked(infosystemDrOperationsRetrieve).mockResolvedValue({
    data: op,
  } as any);
  return renderWithProviders(
    <Provider store={store}>
      <OperationDialog
        resolve={{ operationUuid: (op as any).uuid, operation: op as any }}
      />
    </Provider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  ENV.roles = [] as any;
  vi.mocked(infosystemDrOperationsCommandRetrieve).mockResolvedValue({
    data: { manifest: { spec: { components: [] } } },
  } as any);
  vi.mocked(infosystemDrGatesList).mockResolvedValue(mockListResponse([]));
  vi.mocked(infosystemEnvironmentsListUsersList).mockResolvedValue(
    mockListResponse([]),
  );
  vi.mocked(infosystemDrPackagesList).mockResolvedValue(
    mockListResponse([
      {
        uuid: 'pkg-1',
        operation: 'op-1',
        revision: '2026-11-25T10-43-42Z',
        size_bytes: 3 * 1024 ** 3,
        store_name: 'Lab store',
      },
    ]),
  );
  vi.mocked(infosystemDrValidationsList).mockResolvedValue(
    mockListResponse([
      {
        uuid: 'run-v',
        operation: 'op-1',
        number: 4,
        verdict: 'passed',
        levels: [
          {
            level: 'infrastructure',
            verdict: 'passed',
            seconds: 42,
            checks: [{ name: 'ping-db', verdict: 'passed' }],
          },
        ],
        clone_seconds: 300,
        torn_down: true,
        report_sha256: '',
      },
    ]),
  );
});

describe('Operation dialog', () => {
  it('titles the operation with its kind, state and requester', async () => {
    renderDialog(operation({}));
    expect(
      await screen.findByText(
        /^Backup · Completed · requested by Rita Requester/,
      ),
    ).toBeInTheDocument();
  });

  it('shows a backup its stages and the package it stored', async () => {
    renderDialog(operation({}));
    const dialog = await screen.findByTestId('dr-operation-dialog');
    expect(within(dialog).getByTestId('dr-stages')).toBeInTheDocument();
    const section = await within(dialog).findByTestId('dr-operation-package');
    expect(
      await within(section).findByText('2026-11-25T10-43-42Z'),
    ).toBeInTheDocument();
    expect(section).toHaveTextContent('Lab store');
    expect(
      within(dialog).queryByTestId('dr-operation-validation'),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByTestId('recovery-run-steps'),
    ).not.toBeInTheDocument();
  });

  it('shows a validation its run, levels and verdict', async () => {
    renderDialog(operation({ operation: 'validate' }));
    const section = await screen.findByTestId('dr-operation-validation');
    expect(await within(section).findByText('Run #4')).toBeInTheDocument();
    expect(section).toHaveTextContent('Passed');
    expect(within(section).getAllByTestId('dr-validation-level')).toHaveLength(
      1,
    );
    expect(
      screen.queryByTestId('dr-operation-package'),
    ).not.toBeInTheDocument();
  });

  it('shows a recovery its steps, and the gate it waits at with its buttons', async () => {
    renderDialog(
      operation({
        operation: 'recover',
        state: 'WAITING_INPUT',
        finished_at: null,
        gates: [gateRun({})],
      }),
    );
    expect(await screen.findByTestId('recovery-run-steps')).toBeInTheDocument();
    const card = await screen.findByTestId('recovery-gate-card');
    expect(within(card).getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('keeps the gate buttons from a viewer who may not act', async () => {
    renderDialog(
      operation({
        operation: 'validate',
        state: 'WAITING_INPUT',
        finished_at: null,
        gates: [
          gateRun({
            you: {
              can_act: false,
              secrets: [],
              reason: 'You asked for this operation.',
            },
          }),
        ],
      }),
    );
    const card = await screen.findByTestId('recovery-gate-card');
    expect(
      within(card).getByRole('button', { name: 'Approve' }),
    ).toBeDisabled();
  });

  it('shows no gate to act on once the operation has ended', async () => {
    renderDialog(
      operation({
        operation: 'recover',
        state: 'COMPLETED',
        gates: [
          gateRun({ state: 'cleared', cleared_at: '2026-11-25T04:05:00Z' }),
        ],
      }),
    );
    expect(
      await screen.findByTestId('recovery-cleared-gate'),
    ).toHaveTextContent('Release for recovery cleared at');
    expect(screen.queryByTestId('recovery-gate-card')).not.toBeInTheDocument();
  });

  it('says why a failed operation failed, and that an aborted one was stopped', async () => {
    const { unmount } = renderDialog(
      operation({
        state: 'FAILED',
        reason_code: 'precondition-failed',
        failure: {
          reason_code: 'precondition-failed',
          cause: 'target-not-configured',
          detail: null,
        },
      }),
    );
    const failed = await screen.findByTestId('recovery-failed');
    expect(failed).toHaveTextContent('The backup failed.');
    expect(failed).toHaveTextContent(
      'precondition failed: target not configured',
    );
    unmount();
    renderDialog(operation({ operation: 'recover', state: 'ABORTED' }));
    expect(await screen.findByTestId('recovery-failed')).toHaveTextContent(
      'The recovery was aborted.',
    );
  });
});
