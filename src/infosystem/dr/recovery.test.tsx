import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrGatesCreate,
  infosystemDrGatesList,
  infosystemDrOperationsGateApprove,
  infosystemDrOperationsGateComplete,
  infosystemDrOperationsGateConfirm,
  infosystemDrOperationsList,
  infosystemDrOperationsRetrieve,
  infosystemsDrPolicyRetrieve,
  infosystemsDrRecoveryPlanRetrieve,
  infosystemsListUsersList,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { formatDateTime } from '@/core/dateUtils';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { GateDialog } from './gates';
import { OperationDialog } from './OperationDialog';
import {
  buildRunSteps,
  currentStepIndex,
  GateCard,
  getRecoverReason,
  RecoveryTab,
} from './recovery';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'Lab three-tier',
  customer: 'org-1',
  project: 'p-1',
} as any;

const POLICY = {
  executor: 'agent',
  profiles: ['p-1'],
  store: 's-1',
  rto: '8h',
  secrets_required: [{ name: 'vault-unseal' }, { name: 'db-master' }],
  created: '2026-11-24T22:54:52Z',
};

/** The live lab plan: one manual "Runbook" gate before the handover. */
const PLAN = {
  source: 'package',
  revision: '2026-11-25T00-35-55Z',
  target: 'rhosp17',
  stages: [
    {
      key: 'transfer',
      kind: 'step',
      title: 'Transfer the package',
      components: [],
      estimate_seconds: 228,
      basis: 'descriptor',
      notes: [],
      gate: null,
    },
    {
      key: 'boot-1',
      kind: 'step',
      title: 'Boot level 1',
      components: ['is-db-1'],
      estimate_seconds: 180,
      basis: 'default',
      notes: [],
      gate: null,
    },
    {
      key: 'gate-g-runbook',
      kind: 'gate',
      title: 'Runbook',
      components: [],
      estimate_seconds: 900,
      basis: 'default',
      notes: [],
      gate: 'g-runbook',
    },
  ],
  estimate_seconds: 3048,
  rto_seconds: 28800,
  within_rto: true,
  gaps: [
    {
      kind: 'component-without-checks',
      subject: 'is-db-1',
      detail: 'No application-level check targets it.',
    },
    {
      kind: 'component-without-checks',
      subject: 'is-web-1',
      detail: 'No application-level check targets it.',
    },
    {
      kind: 'secret-without-source',
      subject: 'vault-unseal',
      detail: 'No secret gate has custodians confirm this secret.',
    },
  ],
  errors: [],
};

/** The recovery's plan as dr_plan gives it: one step, and its insert points. */
const DR_PLAN = {
  operation: 'recover',
  available: true,
  unavailable_reason: '',
  rto_seconds: 28800,
  total_seconds: 228,
  rows: [
    {
      type: 'step',
      key: 'transfer',
      stage: 'transfer',
      title: 'Transfer the package',
      level: null,
      phase: null,
      components: [],
      estimate_seconds: 228,
    },
  ],
  slots: [
    {
      position: 'before-transfer',
      level: null,
      after_key: null,
      label: 'Before the transfer',
    },
    {
      position: 'after-restore',
      level: null,
      after_key: 'restore',
      label: 'After the restore (is-db-1)',
    },
  ],
  findings: [],
};

const gate = (overrides: object) => ({
  uuid: 'g-runbook',
  infosystem: 'is-1',
  position: 'before-handover',
  order: 0,
  kind: 'manual',
  title: 'Runbook',
  instructions: 'Lab test system; no DNS cutover.',
  approvals_required: 1,
  secret_names: [],
  confirmations_required: 1,
  owner_role: '',
  timeout: '1d',
  timeout_seconds: 86400,
  ...overrides,
});

const RELEASE = gate({
  uuid: 'g-release',
  position: 'before-transfer',
  kind: 'approval',
  title: 'Cross-border release',
  approvals_required: 2,
  instructions: '',
});
const UNSEAL = gate({
  uuid: 'g-unseal',
  position: 'after-restore',
  kind: 'secret',
  title: 'Manual unseal',
  secret_names: ['vault-unseal'],
  confirmations_required: 3,
});
const RUNBOOK = gate({});

const run = (overrides: object) => ({
  uuid: 'run-1',
  gate: 'g-release',
  title: 'Cross-border release',
  kind: 'approval',
  position: 'before-transfer',
  instructions: 'Ask the **data officer**.',
  state: 'pending',
  opened_at: '2026-11-25T04:00:00Z',
  deadline: '2026-11-26T04:00:00Z',
  cleared_at: null,
  waited_seconds: 2820,
  timeout_seconds: 86400,
  approvals_given: 1,
  approvals_required: 2,
  approvers: ['Alice Approver'],
  confirmations: [],
  owner_role: '',
  completed_by: '',
  you: { can_act: true, secrets: [], reason: '' },
  ...overrides,
});

const recovery = (state: string, gates: object[], stage = '') => ({
  uuid: 'op-r',
  operation: 'recover',
  state,
  stage,
  executor: 'agent',
  requested_by_name: 'Rita Requester',
  reason_code: state === 'FAILED' ? 'input-timeout' : '',
  created: '2026-11-25T03:50:00Z',
  finished_at: null,
  gates,
  timing: { stages: [], artifacts: [] },
});

/**
 * The operation the list mock gives, in its details dialog: a recovery is
 * followed there now, not on the Recovery tab.
 */
const renderRun = async () => {
  const { data } = await (infosystemDrOperationsList as any)();
  const op = { infosystem: 'is-1', ...data[0] };
  vi.mocked(infosystemDrOperationsRetrieve).mockResolvedValue({
    data: op,
  } as any);
  return renderWithProviders(
    <Provider store={store}>
      <OperationDialog resolve={{ operationUuid: op.uuid, operation: op }} />
    </Provider>,
  );
};

const renderTab = (canManage = true) =>
  renderWithProviders(
    <Provider store={store}>
      <RecoveryTab
        infosystem={INFOSYSTEM}
        canManage={canManage}
        canRequest={canManage}
      />
    </Provider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  ENV.roles = [
    {
      name: 'INFOSYSTEM.DR_APPROVER',
      permissions: [PermissionEnum.APPROVE_DR_GATE],
    },
    // An organization's own clone of the approver role.
    { name: 'ORG.GATEKEEPER', permissions: [PermissionEnum.APPROVE_DR_GATE] },
    { name: 'INFOSYSTEM.MANAGER', permissions: [] },
  ] as any;
  vi.mocked(infosystemsDrPolicyRetrieve).mockResolvedValue({
    data: POLICY,
  } as any);
  // The plan of an operation (dr_plan) is asked through the same SDK
  // function, pointed at its URL.
  vi.mocked(infosystemsDrRecoveryPlanRetrieve).mockImplementation(((options) =>
    Promise.resolve({
      data: options.url ? DR_PLAN : PLAN,
    })) as any);
  vi.mocked(infosystemDrGatesList).mockResolvedValue(
    mockListResponse([RUNBOOK]),
  );
  vi.mocked(infosystemDrOperationsList).mockResolvedValue(mockListResponse([]));
  vi.mocked(infosystemsListUsersList).mockResolvedValue(mockListResponse([]));
});

describe('Recovery: plan', () => {
  it('puts the steps first, with Recover in their toolbar opening the wizard', async () => {
    renderTab();
    const settings = await screen.findByTestId('dr-steps-settings');
    // The toolbar is drawn again as the plan loads: find the button anew.
    const button = await waitFor(() => {
      const found = within(settings).getByRole('button', { name: 'Recover' });
      expect(found).toBeEnabled();
      return found;
    });
    await userEvent.click(button);
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1]).toEqual(
      expect.objectContaining({
        resolve: expect.objectContaining({
          infosystem: INFOSYSTEM,
          canManage: true,
          revision: '2026-11-25T00-35-55Z',
        }),
      }),
    );
    // The plan card is gone: the wizard reviews the plan.
    expect(screen.queryByTestId('recovery-plan')).not.toBeInTheDocument();
  });

  it('leaves the last recovery to its operation details', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([recovery('COMPLETED', [])]),
    );
    renderTab();
    await screen.findByText('Transfer the package');
    expect(screen.queryByTestId('recovery-run')).not.toBeInTheDocument();
    expect(screen.queryByText('Last recovery')).not.toBeInTheDocument();
  });

  it('keeps Recover disabled while there is no package', async () => {
    vi.mocked(infosystemsDrRecoveryPlanRetrieve).mockImplementation(((
      options,
    ) =>
      Promise.resolve({
        data: options.url
          ? DR_PLAN
          : {
              ...PLAN,
              revision: null,
              gaps: [{ kind: 'no-package', subject: '', detail: '' }],
            },
      })) as any);
    renderTab();
    await screen.findByText('Transfer the package');
    await waitFor(() =>
      expect(infosystemsDrRecoveryPlanRetrieve).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole('button', { name: 'Recover' })).toBeDisabled();
  });

  it('hides the Recover button from a reader', async () => {
    renderTab(false);
    await screen.findByText('Transfer the package');
    expect(
      screen.queryByRole('button', { name: 'Recover' }),
    ).not.toBeInTheDocument();
  });

  it('says why a recovery cannot start', () => {
    const plan = PLAN as any;
    expect(
      getRecoverReason({ policy: POLICY as any, plan, busy: false }),
    ).toBeUndefined();
    expect(
      getRecoverReason({ policy: POLICY as any, plan, busy: true }),
    ).toMatch(/still going/);
    expect(
      getRecoverReason({
        policy: { ...POLICY, executor: 'builtin' } as any,
        plan,
        busy: false,
      }),
    ).toMatch(/built-in executor/);
    expect(
      getRecoverReason({
        policy: { ...POLICY, profiles: [] } as any,
        plan,
        busy: false,
      }),
    ).toMatch(/target profile/);
    expect(
      getRecoverReason({
        policy: POLICY as any,
        plan: {
          ...plan,
          gaps: [{ kind: 'no-package', subject: '', detail: '' }],
        },
        busy: false,
      }),
    ).toMatch(/back up first/);
  });
});

describe('Recovery: gate dialog', () => {
  it('adds a secret gate with the fields of its kind', async () => {
    vi.mocked(infosystemDrGatesCreate).mockResolvedValue({ data: {} } as any);
    renderWithProviders(
      <GateDialog
        resolve={{
          infosystem: INFOSYSTEM,
          policy: POLICY as any,
          preset: {
            kind: 'secret',
            title: 'Manual unseal',
            position: 'after-restore',
            secret_names: ['vault-unseal'] as any,
          },
        }}
      />,
    );
    // The gap's position is preselected as the insert point.
    expect(
      await screen.findByText('After the restore (is-db-1)'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Approvals required')).toBeNull();
    const confirmations = screen.getByLabelText(
      'Confirmations required for each',
    );
    await userEvent.clear(confirmations);
    await userEvent.type(confirmations, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemDrGatesCreate).toHaveBeenCalledWith({
        body: {
          infosystem: 'is-1',
          operation: 'recover',
          title: 'Manual unseal',
          position: 'after-restore',
          level: null,
          kind: 'secret',
          instructions: '',
          timeout: '1d',
          secret_names: ['vault-unseal'],
          confirmations_required: 3,
        },
      }),
    );
  });
});

describe('Recovery: a recovery as it goes', () => {
  it('orders its steps and finds the gate it waits at', () => {
    const op = recovery(
      'WAITING_INPUT',
      [
        run({
          state: 'cleared',
          cleared_at: '2026-11-25T04:12:00Z',
          approvals_given: 2,
          approvers: ['Alice Approver', 'Bob Approver'],
        }),
        run({
          uuid: 'run-2',
          gate: 'g-unseal',
          title: 'Manual unseal',
          kind: 'secret',
          position: 'after-restore',
        }),
      ],
      'restore',
    ) as any;
    const steps = buildRunSteps(op, [RELEASE, UNSEAL, RUNBOOK] as any);
    expect(steps.map((step) => step.label)).toEqual([
      'Requested',
      'Cross-border release',
      'Transfer',
      'Restore',
      'Manual unseal',
      'Applications and checks',
      'Runbook',
      'Handover',
      'Completed',
    ]);
    expect(currentStepIndex(op, steps)).toBe(4);
    // Restoring, with no gate run yet: the configured gates stay ahead.
    const restoring = { ...op, state: 'RUNNING', gates: [] };
    expect(
      currentStepIndex(
        restoring,
        buildRunSteps(restoring, [RELEASE, UNSEAL, RUNBOOK] as any),
      ),
    ).toBe(3);
  });

  it.each(['COMPLETED', 'ABORTED', 'FAILED'])(
    'shows a %s recovery with only the gates it ran',
    (state) => {
      const op = recovery(state, [
        run({
          state: 'cleared',
          cleared_at: '2026-11-25T04:12:00Z',
          approvals_given: 2,
        }),
      ]) as any;
      // The unseal and runbook gates were added after it ran.
      const steps = buildRunSteps(op, [RELEASE, UNSEAL, RUNBOOK] as any);
      expect(steps.map((step) => step.label)).toEqual([
        'Requested',
        'Cross-border release',
        'Transfer',
        'Restore',
        'Applications and checks',
        'Handover',
        'Completed',
      ]);
      expect(steps.filter((step) => step.run)).toHaveLength(1);
    },
  );

  it('shows the cleared gate and the one it waits at, with who and how long', async () => {
    vi.mocked(infosystemDrGatesList).mockResolvedValue(
      mockListResponse([RELEASE, UNSEAL]),
    );
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([
        recovery(
          'WAITING_INPUT',
          [
            run({
              state: 'cleared',
              cleared_at: '2026-11-25T04:12:00Z',
              approvals_given: 2,
              approvers: ['Alice Approver', 'Bob Approver'],
            }),
            run({
              uuid: 'run-2',
              gate: 'g-unseal',
              title: 'Manual unseal',
              kind: 'secret',
              position: 'after-restore',
              approvers: [],
              confirmations: [
                {
                  secret_name: 'vault-unseal',
                  given: 2,
                  required: 3,
                  confirmed_by: ['Carol Custodian', 'Dan Custodian'],
                },
                {
                  secret_name: 'db-master',
                  given: 0,
                  required: 1,
                  confirmed_by: [],
                },
              ],
              // A custodian of the unseal key only.
              you: { can_act: true, secrets: ['vault-unseal'], reason: '' },
            }),
          ],
          'restore',
        ),
      ]),
    );
    vi.mocked(infosystemDrOperationsGateConfirm).mockResolvedValue({
      data: {},
    } as any);
    await renderRun();
    const banner = await screen.findByTestId('recovery-cleared-gate');
    expect(banner).toHaveTextContent(
      `Cross-border release cleared at ${formatDateTime('2026-11-25T04:12:00Z')}`,
    );
    expect(banner).toHaveTextContent('By Alice Approver, Bob Approver.');
    // No plan while a recovery runs.
    expect(screen.queryByTestId('recovery-plan')).not.toBeInTheDocument();
    const card = screen.getByTestId('recovery-gate-card');
    expect(card).toHaveTextContent('2 of 3 shares');
    expect(card).toHaveTextContent('Carol Custodian');
    expect(card).toHaveTextContent('2 more confirmations needed');
    expect(
      within(card).getAllByRole('button', { name: /Confirm key share/ }),
    ).toHaveLength(1);
    expect(card).toHaveTextContent('Waiting 47m of 1d');
    expect(within(card).getByRole('progressbar')).toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole('button', {
        name: 'Confirm key share of vault-unseal',
      }),
    );
    await waitFor(() =>
      expect(infosystemDrOperationsGateConfirm).toHaveBeenCalledWith({
        path: { uuid: 'op-r' },
        body: { gate: 'g-unseal', secret_name: 'vault-unseal' },
      }),
    );
  });
});

describe('Recovery: approvers of a running recovery', () => {
  it('warns when the approvers, the requester aside, cannot clear the gate', async () => {
    vi.mocked(infosystemDrGatesList).mockResolvedValue(
      mockListResponse([RELEASE]),
    );
    vi.mocked(infosystemsListUsersList).mockResolvedValue(
      mockListResponse([
        { user_uuid: 'u-rita', role_name: 'INFOSYSTEM.DR_APPROVER' },
        { user_uuid: 'u-bob', role_name: 'INFOSYSTEM.DR_APPROVER' },
      ]),
    );
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([
        {
          ...recovery('WAITING_INPUT', [
            run({ approvals_given: 0, approvers: [] }),
          ]),
          requested_by_uuid: 'u-rita',
        },
      ]),
    );
    await renderRun();
    expect(
      await screen.findByTestId('recovery-approver-shortage'),
    ).toHaveTextContent(
      'needs 2 different people, and the team has 1 DR approver besides the requester',
    );
  });

  it('counts every role that grants approving, over every page of the team', async () => {
    const firstPage = mockListResponse(
      [
        { user_uuid: 'u-1', role_name: 'INFOSYSTEM.DR_APPROVER' },
        { user_uuid: 'u-2', role_name: 'INFOSYSTEM.MANAGER' },
      ],
      3,
    );
    firstPage.response.headers.append(
      'link',
      '<http://example.com/?page=2>; rel="next"',
    );
    vi.mocked(infosystemsListUsersList).mockImplementation((({ query }) =>
      Promise.resolve(
        query.page === 2
          ? mockListResponse(
              [{ user_uuid: 'u-3', role_name: 'ORG.GATEKEEPER' }],
              3,
            )
          : firstPage,
      )) as any);
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([
        recovery('WAITING_INPUT', [
          run({ approvals_given: 0, approvers: [], approvals_required: 3 }),
        ]),
      ]),
    );
    await renderRun();
    expect(
      await screen.findByTestId('recovery-approver-shortage'),
    ).toHaveTextContent(
      'needs 3 different people, and the team has 2 DR approvers',
    );
  });
});

describe('Recovery: a finished recovery', () => {
  it.each(['ABORTED', 'FAILED'])(
    'shows no gate to act on once the recovery is %s',
    async (state) => {
      vi.mocked(infosystemDrOperationsList).mockResolvedValue(
        mockListResponse([recovery(state, [run({})])]),
      );
      await renderRun();
      await screen.findByTestId('dr-operation-dialog');
      expect(
        screen.queryByTestId('recovery-gate-card'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Approve' }),
      ).not.toBeInTheDocument();
    },
  );

  it('names the gate a recovery timed out at', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([recovery('FAILED', [run({ state: 'timed-out' })])]),
    );
    await renderRun();
    expect(await screen.findByTestId('recovery-failed')).toHaveTextContent(
      'nobody cleared Cross-border release in time',
    );
  });
});

describe('Recovery: the gate card', () => {
  const renderCard = (runOverrides: object) =>
    renderWithProviders(
      <GateCard
        op={recovery('WAITING_INPUT', []) as any}
        run={run(runOverrides) as any}
      />,
    );

  it('approves when the API says the viewer may, and shows the instructions', async () => {
    vi.mocked(infosystemDrOperationsGateApprove).mockResolvedValue({
      data: {},
    } as any);
    renderCard({});
    expect(screen.getByTestId('recovery-gate-instructions')).toHaveTextContent(
      'data officer',
    );
    expect(screen.getByTestId('recovery-gate-missing')).toHaveTextContent(
      '1 more approval needed',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() =>
      expect(infosystemDrOperationsGateApprove).toHaveBeenCalledWith({
        path: { uuid: 'op-r' },
        body: { gate: 'g-release' },
      }),
    );
  });

  it('keeps Approve disabled with the reason the API gives', async () => {
    renderCard({
      you: {
        can_act: false,
        secrets: [],
        reason: 'You requested this recovery: someone else must approve it.',
      },
    });
    const button = screen.getByRole('button', { name: 'Approve' });
    expect(button).toBeDisabled();
    await userEvent.setup({ pointerEventsCheck: 0 }).hover(button);
    expect(
      (
        await screen.findAllByText(
          'You requested this recovery: someone else must approve it.',
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it('says why a viewer has no key share to confirm', () => {
    renderCard({
      kind: 'secret',
      title: 'Manual unseal',
      approvers: [],
      confirmations: [
        {
          secret_name: 'vault-unseal',
          given: 1,
          required: 3,
          confirmed_by: ['Carol Custodian'],
        },
      ],
      you: {
        can_act: false,
        secrets: [],
        reason: 'You have confirmed every secret you may.',
      },
    });
    expect(
      screen.queryByRole('button', { name: /Confirm key share/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('recovery-gate-reason')).toHaveTextContent(
      'You have confirmed every secret you may.',
    );
  });

  it('marks a manual step done when the viewer may, and opens its runbook', async () => {
    vi.mocked(infosystemDrOperationsGateComplete).mockResolvedValue({
      data: {},
    } as any);
    renderCard({
      gate: 'g-runbook',
      kind: 'manual',
      title: 'Runbook',
      approvers: [],
      instructions: 'Point **DNS** at the new site.',
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Mark step done' }),
    );
    await waitFor(() =>
      expect(infosystemDrOperationsGateComplete).toHaveBeenCalledWith({
        path: { uuid: 'op-r' },
        body: { gate: 'g-runbook' },
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Open runbook' }));
    expect(
      await screen.findByRole('dialog', { name: 'Runbook' }),
    ).toHaveTextContent('Point DNS at the new site.');
  });

  it('keeps a manual step from a viewer without its owner role', async () => {
    renderCard({
      kind: 'manual',
      title: 'DNS cutover',
      owner_role: 'NETWORK.OPERATOR',
      approvers: [],
      you: {
        can_act: false,
        secrets: [],
        reason: 'Only holders of NETWORK.OPERATOR may mark it done.',
      },
    });
    const button = screen.getByRole('button', { name: 'Mark step done' });
    expect(button).toBeDisabled();
    // The reason is the API's, word for word.
    await userEvent.setup({ pointerEventsCheck: 0 }).hover(button);
    expect(
      (
        await screen.findAllByText(
          'Only holders of NETWORK.OPERATOR may mark it done.',
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it('fails red when the gate timed out, with nothing left to press', () => {
    renderCard({
      state: 'timed-out',
      waited_seconds: 86400,
      you: { can_act: false, secrets: [], reason: 'The gate is not pending.' },
    });
    const card = screen.getByTestId('recovery-gate-card');
    expect(card).toHaveAttribute('data-state', 'timed-out');
    expect(card).toHaveTextContent('Nobody cleared the gate in time.');
    expect(card).toHaveTextContent('input-timeout');
    expect(
      screen.queryByRole('button', { name: 'Approve' }),
    ).not.toBeInTheDocument();
  });
});
