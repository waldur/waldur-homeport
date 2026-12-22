import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrGatesCreate,
  infosystemDrGatesDestroy,
  infosystemDrGatesList,
  infosystemDrGatesPartialUpdate,
  infosystemDrGatesReorder,
  infosystemEnvironmentsDrPlanRetrieve,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { setRoles } from '../session';
import { renderWithProviders, testStore as store } from '../test/render';
import { openAndSelectOption } from '../test/select';
import { mockListResponse } from '../test/utils';

import { GateDialog } from './gates';
import { StepsSettings } from './plan';

// The steps tabs read and write the page's query string.
vi.mock('../router', async (importOriginal) => {
  const { useCallback, useState } = await import('react');
  return {
    ...(await importOriginal<object>()),
    useUrlTab: (tabs: ReadonlyArray<{ key: string }>) => {
      const keys = tabs.map((tab) => tab.key);
      const [active, setActive] = useState<string>();
      const handleSelect = useCallback((key: string) => setActive(key), []);
      return {
        activeKey: keys.includes(active) ? active : keys[0],
        handleSelect,
        defaultActiveKey: keys[0],
      };
    },
  };
});

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'Lab three-tier',
  customer: 'org-1',
  project: 'p-1',
} as any;

const gate = (overrides: object) => ({
  uuid: 'g-release',
  environment: 'is-1',
  operation: 'recover',
  position: 'before-transfer',
  level: null,
  is_enabled: true,
  order: 0,
  kind: 'approval',
  title: 'Cross-border release',
  instructions: 'Ask the **data officer**.',
  approvals_required: 2,
  secret_names: [],
  confirmations_required: 1,
  owner_role: '',
  timeout: '1d',
  timeout_seconds: 86400,
  ...overrides,
});

const RELEASE = gate({});
const SIGN_OFF = gate({
  uuid: 'g-signoff',
  order: 1,
  kind: 'manual',
  title: 'Sign-off',
  instructions: '',
});
const UNSEAL = gate({
  uuid: 'g-unseal',
  position: 'before-level',
  level: 2,
  order: 2,
  kind: 'secret',
  title: 'Manual unseal',
  secret_names: ['vault-unseal', 'db-master'],
  confirmations_required: 3,
  is_enabled: false,
});
const VALIDATE_GATE = gate({
  uuid: 'g-validate',
  operation: 'validate',
  position: 'before-teardown',
  order: 3,
  kind: 'manual',
  title: 'Look around',
});

const step = (overrides: object) => ({
  type: 'step',
  key: 'transfer',
  stage: 'transfer',
  title: 'Transfer the package',
  level: null,
  phase: null,
  components: [],
  estimate_seconds: 228,
  ...overrides,
});

const gateRow = (item: any, stage: string) => ({
  type: 'gate',
  key: `gate:${item.uuid}`,
  stage,
  gate: item,
});

const SLOTS = [
  {
    position: 'before-transfer',
    level: null,
    after_key: null,
    label: 'Before the transfer',
  },
  {
    position: 'before-level',
    level: 2,
    after_key: 'boot-1',
    label: 'Before boot level 2 (is-app-1, is-app-2)',
  },
];

const RECOVER_PLAN = {
  operation: 'recover',
  available: true,
  unavailable_reason: '',
  rto_seconds: 28800,
  total_seconds: 2160,
  rows: [
    gateRow(RELEASE, 'transfer'),
    gateRow(SIGN_OFF, 'transfer'),
    step({}),
    step({
      key: 'restore',
      stage: 'restore',
      title: 'Restore the volumes',
      estimate_seconds: 1200,
    }),
    step({
      key: 'boot-1',
      stage: 'boot',
      title: 'Boot level 1',
      level: 1,
      phase: 'infrastructure',
      components: ['is-db-1'],
      estimate_seconds: 132,
    }),
    gateRow(UNSEAL, 'boot'),
    step({
      key: 'boot-2',
      stage: 'boot',
      title: 'Boot level 2',
      level: 2,
      phase: 'applications',
      components: ['is-app-1', 'is-app-2'],
      estimate_seconds: 600,
    }),
  ],
  slots: SLOTS,
  findings: [
    {
      code: 'over-rto',
      severity: 'warning',
      message: 'The timeouts of the gates add up to more than the RTO.',
      gate: null,
    },
    {
      code: 'no-approver',
      severity: 'error',
      message: 'Cross-border release needs 2 approvers; the team has 1.',
      gate: 'g-release',
    },
  ],
};

const VALIDATE_PLAN = {
  ...RECOVER_PLAN,
  operation: 'validate',
  findings: [],
  rows: [
    step({}),
    step({
      key: 'teardown',
      stage: 'teardown',
      title: 'Tear the copy down',
      estimate_seconds: 60,
    }),
    gateRow(VALIDATE_GATE, 'teardown'),
  ],
};

const FAILBACK_PLAN = {
  ...RECOVER_PLAN,
  operation: 'failback',
  available: false,
  unavailable_reason: 'No DR service of the target supports failback yet.',
  total_seconds: null,
  findings: [],
  rows: [step({ key: 'freeze', stage: 'freeze', title: 'Freeze the system' })],
};

const PLANS = {
  recover: RECOVER_PLAN,
  validate: VALIDATE_PLAN,
  failback: FAILBACK_PLAN,
};

const renderSection = (canManage = true) =>
  renderWithProviders(
    <Provider store={store}>
      <StepsSettings infosystem={INFOSYSTEM} canManage={canManage} />
    </Provider>,
  );

/** The table's body rows, group headers left out. */
const bodyRows = (table: HTMLElement) =>
  within(within(table).getAllByRole('rowgroup')[1])
    .getAllByRole('row')
    .filter((row) => row.getAttribute('data-slot') !== 'table-group-header');

const rowOf = async (text: string) => {
  const table = await screen.findByRole('table');
  return await waitFor(() => {
    const found = bodyRows(table).find((row) =>
      row.textContent?.includes(text),
    );
    expect(found).toBeDefined();
    return found as HTMLElement;
  });
};

const openRowAction = async (text: string, action: string) => {
  const row = await rowOf(text);
  await userEvent.click(within(row).getByRole('button', { name: 'Actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
};

beforeEach(() => {
  vi.clearAllMocks();
  setRoles([] as any);
  vi.mocked(infosystemEnvironmentsDrPlanRetrieve).mockImplementation(((
    options,
  ) =>
    Promise.resolve({
      data: PLANS[options.query.operation],
    })) as any);
  vi.mocked(infosystemDrGatesList).mockResolvedValue(
    mockListResponse([RELEASE, SIGN_OFF, UNSEAL, VALIDATE_GATE]),
  );
});

describe('Steps & settings', () => {
  it('lists the recovery in run order under a header per stage', async () => {
    renderSection();
    await rowOf('Boot level 2');
    expect(infosystemEnvironmentsDrPlanRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
      query: { operation: 'recover' },
    });
    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByTestId('dr-plan-stage')
        .map((header) => header.textContent),
    ).toEqual(['Transfer', 'Restore', 'Boot']);
    const titles = [
      'Cross-border release',
      'Sign-off',
      'Transfer the package',
      'Restore the volumes',
      'Boot level 1',
      'Manual unseal',
      'Boot level 2',
    ];
    const rows = bodyRows(table);
    expect(rows).toHaveLength(titles.length);
    titles.forEach((title, index) =>
      expect(rows[index]).toHaveTextContent(title),
    );
  });

  it('says what each row is, how long it takes, who acts and how it goes on', async () => {
    renderSection();
    const release = await rowOf('Cross-border release');
    expect(release).toHaveTextContent('Approval gate');
    expect(release).toHaveTextContent('Timeout 1d');
    expect(release).toHaveTextContent('DR approvers');
    expect(release).toHaveTextContent('Waits for 2 approvals');
    const unseal = await rowOf('Manual unseal');
    // Three confirmations of each of two secrets.
    expect(unseal).toHaveTextContent('Waits for 6 confirmations');
    expect(unseal).toHaveTextContent('Secret custodians');
    expect(await rowOf('Sign-off')).toHaveTextContent('Waits for a person');
    const transfer = await rowOf('Transfer the package');
    expect(transfer).toHaveTextContent('System step');
    expect(transfer).toHaveTextContent('3m 48s');
    expect(transfer).toHaveTextContent('DR service');
    expect(transfer).toHaveTextContent('Automatic');
  });

  it('shows a dash for checks with nothing to check, and lets every row expand', async () => {
    vi.mocked(infosystemEnvironmentsDrPlanRetrieve).mockResolvedValue({
      data: {
        ...RECOVER_PLAN,
        rows: [
          ...RECOVER_PLAN.rows,
          step({
            key: 'checks',
            stage: 'checks',
            title: 'Application checks',
            estimate_seconds: 0,
          }),
        ],
      },
    } as any);
    renderSection();
    const checks = await rowOf('Application checks');
    expect(checks).not.toHaveTextContent('0s');
    expect(checks).toHaveTextContent('—');
    // A step without components expands as well, so every name lines up.
    const transfer = await rowOf('Transfer the package');
    await userEvent.click(within(transfer).getAllByRole('button')[0]);
    expect(
      await screen.findByText('Copies the package to the target.'),
    ).toBeInTheDocument();
  });

  it('lists every row of a long plan, with no pager', async () => {
    const levels = Array.from({ length: 12 }, (_, index) =>
      step({
        key: `boot-${index + 1}`,
        stage: 'boot',
        title: `Boot level ${index + 1}`,
        level: index + 1,
      }),
    );
    vi.mocked(infosystemEnvironmentsDrPlanRetrieve).mockResolvedValue({
      data: { ...RECOVER_PLAN, rows: levels },
    } as any);
    renderSection();
    await rowOf('Boot level 12');
    expect(bodyRows(screen.getByRole('table'))).toHaveLength(12);
  });

  it('says in a boot step where the boot order comes from', async () => {
    renderSection();
    const boot = await rowOf('Boot level 2');
    await userEvent.click(within(boot).getAllByRole('button')[0]);
    const hint = await screen.findByTestId('dr-boot-order-hint');
    expect(hint).toHaveTextContent(
      "Boot order comes from the components' depends-on connections.",
    );
    expect(
      within(hint).getByRole('link', { name: 'Open the connections' }),
    ).toBeInTheDocument();
    // The table keeps its rows open in the store: close it for the others.
    await userEvent.click(within(boot).getAllByRole('button')[0]);
  });

  it('locks the steps: generated from the manifest, with no actions', async () => {
    renderSection();
    const transfer = await rowOf('Transfer the package');
    expect(transfer).toHaveTextContent('Generated from the manifest');
    expect(
      within(transfer).queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
    expect(
      within(await rowOf('Cross-border release')).getByRole('button', {
        name: 'Actions',
      }),
    ).toBeInTheDocument();
  });

  it('expands a step to its components, a gate to its instructions and who acts', async () => {
    renderSection();
    const boot = await rowOf('Boot level 2');
    await userEvent.click(within(boot).getAllByRole('button')[0]);
    expect(await screen.findByText('is-app-1, is-app-2')).toBeInTheDocument();
    const release = await rowOf('Cross-border release');
    await userEvent.click(within(release).getAllByRole('button')[0]);
    expect(await screen.findByText('data officer')).toBeInTheDocument();
    expect(
      screen.getByText('2 approvals from DR approvers'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'DR approvers of the infosystem; never the one who asked for the operation.',
      ),
    ).toBeInTheDocument();
  });

  it('dims a disabled gate and enables it again', async () => {
    vi.mocked(infosystemDrGatesPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    renderSection();
    const unseal = await rowOf('Manual unseal');
    expect(unseal).toHaveTextContent('Disabled');
    expect(unseal.className).toContain('step-row--disabled');
    await openRowAction('Manual unseal', 'Enable');
    await waitFor(() =>
      expect(infosystemDrGatesPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'g-unseal' },
        body: { is_enabled: true },
      }),
    );
  });

  it('disables an enabled gate', async () => {
    vi.mocked(infosystemDrGatesPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    renderSection();
    await openRowAction('Cross-border release', 'Disable');
    await waitFor(() =>
      expect(infosystemDrGatesPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'g-release' },
        body: { is_enabled: false },
      }),
    );
  });

  it('moves a gate within its insert point, sending every gate in order', async () => {
    vi.mocked(infosystemDrGatesReorder).mockResolvedValue({ data: {} } as any);
    renderSection();
    const row = await rowOf('Cross-border release');
    await userEvent.click(within(row).getByRole('button', { name: 'Actions' }));
    // First at its insert point: it goes no higher.
    expect(
      await screen.findByRole('menuitem', { name: 'Move up' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Move down' }));
    await waitFor(() =>
      expect(infosystemDrGatesReorder).toHaveBeenCalledWith({
        body: {
          environment: 'is-1',
          gates: ['g-signoff', 'g-release', 'g-unseal', 'g-validate'],
        },
      }),
    );
  });

  it('deletes a gate once confirmed', async () => {
    vi.mocked(infosystemDrGatesDestroy).mockResolvedValue({ data: {} } as any);
    renderSection();
    await openRowAction('Sign-off', 'Delete');
    await waitFor(() =>
      expect(infosystemDrGatesDestroy).toHaveBeenCalledWith({
        path: { uuid: 'g-signoff' },
      }),
    );
  });

  it('shows a reader the plan without Add gate or row actions', async () => {
    renderSection(false);
    const row = await rowOf('Cross-border release');
    expect(
      within(row).queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add gate' }),
    ).not.toBeInTheDocument();
  });

  it('switches to the validation plan', async () => {
    renderSection();
    await rowOf('Boot level 2');
    await userEvent.click(screen.getByRole('tab', { name: /DR validation/ }));
    await rowOf('Look around');
    expect(infosystemEnvironmentsDrPlanRetrieve).toHaveBeenCalledWith(
      expect.objectContaining({ query: { operation: 'validate' } }),
    );
    expect(
      within(screen.getByRole('table'))
        .getAllByTestId('dr-plan-stage')
        .map((header) => header.textContent),
    ).toEqual(['Transfer', 'Teardown']);
  });

  it('shows the failback plan and its gates, and why it cannot be requested', async () => {
    renderSection();
    await rowOf('Boot level 2');
    await userEvent.click(screen.getByRole('tab', { name: /Failback/ }));
    await rowOf('Freeze the system');
    expect(await screen.findByTestId('dr-plan-unavailable')).toHaveTextContent(
      'No DR service of the target supports failback yet.',
    );
    // Its gates are configured all the same; there is nothing to request.
    expect(screen.getByRole('button', { name: 'Add gate' })).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: /Recover|Request|Fail back/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('dr-plan-estimate')).toHaveTextContent(
      'No estimate yet',
    );
  });

  it('sums the findings up in one line, the blocking error first', async () => {
    renderSection();
    const summary = await screen.findByTestId('dr-findings-summary');
    expect(summary).toHaveTextContent('Recovery is blocked');
    expect(
      within(summary)
        .getAllByTestId('dr-findings-count')
        .map((item) => [item.dataset.severity, item.textContent]),
    ).toEqual([
      ['error', '1 error'],
      ['warning', '1 warning'],
    ]);
    // Not stacked over the table any more.
    expect(screen.queryByTestId('dr-plan-finding')).not.toBeInTheDocument();
    await userEvent.click(
      within(summary).getByRole('button', { name: 'Review findings' }),
    );
    expect(vi.mocked(useModal().openDialog).mock.calls.at(-1)[1]).toEqual(
      expect.objectContaining({
        resolve: expect.objectContaining({ operation: 'recover' }),
      }),
    );
  });

  it('shows no summary for a plan without findings', async () => {
    renderSection();
    await screen.findByTestId('dr-findings-summary');
    await userEvent.click(screen.getByRole('tab', { name: /DR validation/ }));
    await rowOf('Look around');
    expect(screen.queryByTestId('dr-findings-summary')).not.toBeInTheDocument();
  });

  it('previews the stages with their steps and enabled gates, against the RTO', async () => {
    renderSection();
    const sequence = await screen.findByRole('region', {
      name: 'Step sequence',
    });
    for (const stage of ['Transfer', 'Restore', 'Boot']) {
      expect(within(sequence).getByText(stage)).toBeInTheDocument();
    }
    expect(
      within(sequence)
        .getAllByTestId('dr-plan-sequence-estimate')
        .map((item) => item.textContent),
    ).toEqual(['≈ 3m 48s', '≈ 20m', '≈ 12m 12s']);
    expect(
      within(sequence)
        .getAllByTestId('dr-plan-sequence-gate')
        .map((item) => item.textContent),
    ).toEqual(['Cross-border release', 'Sign-off']);
    const estimate = screen.getByTestId('dr-plan-estimate');
    expect(estimate).toHaveTextContent('Estimated 36m of 8h RTO');
    expect(estimate).toHaveAttribute('data-state', 'success');
  });
});

describe('Gate dialog: insert point', () => {
  it('adds a gate before a boot level of the validation', async () => {
    vi.mocked(infosystemDrGatesCreate).mockResolvedValue({ data: {} } as any);
    const user = userEvent.setup();
    renderWithProviders(
      <GateDialog
        resolve={{ infosystem: INFOSYSTEM, operation: 'validate' }}
      />,
    );
    await user.type(screen.getByLabelText(/Title/), 'App owner go-ahead');
    await openAndSelectOption(
      user,
      'Insert point',
      'Before boot level 2 (is-app-1, is-app-2)',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemDrGatesCreate).toHaveBeenCalledWith({
        body: expect.objectContaining({
          environment: 'is-1',
          operation: 'validate',
          title: 'App owner go-ahead',
          position: 'before-level',
          level: 2,
          kind: 'approval',
          approvals_required: 2,
        }),
      }),
    );
  });

  it('requires an insert point', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <GateDialog resolve={{ infosystem: INFOSYSTEM, operation: 'recover' }} />,
    );
    await user.type(screen.getByLabelText(/Title/), 'Go-ahead');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(infosystemDrGatesCreate).not.toHaveBeenCalled();
  });

  it('edits a before-level gate with its boot level', async () => {
    vi.mocked(infosystemDrGatesPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    const user = userEvent.setup();
    renderWithProviders(
      <GateDialog
        resolve={{ infosystem: INFOSYSTEM, gate: { ...UNSEAL } as any }}
      />,
    );
    const level = screen.getByLabelText(/Boot level/);
    await user.clear(level);
    await user.type(level, '3');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemDrGatesPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'g-unseal' },
        body: expect.objectContaining({ position: 'before-level', level: 3 }),
      }),
    );
  });
});
