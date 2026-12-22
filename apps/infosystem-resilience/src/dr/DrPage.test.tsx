import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrOperationsAbort,
  infosystemDrOperationsCommandRetrieve,
  infosystemDrOperationsList,
  infosystemDrOperationsTimelineList,
  infosystemDrPackagesCount,
  infosystemDrPackagesList,
  infosystemDrPackagesRetrieve,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemDrValidationsCount,
  infosystemEnvironmentsDrManifestRetrieve,
  infosystemEnvironmentsDrOperation,
  infosystemEnvironmentsDrPolicyRetrieve,
  infosystemEnvironmentsDrPolicyUpdate,
  infosystemEnvironmentsDrPreflightRetrieve,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { useUser } from '../session';
import { renderWithProviders, testStore as store } from '../test/render';
import { mockListResponse } from '../test/utils';

import { DrPage } from './DrPage';
import { DrPolicyDialog } from './DrPolicyDialog';

/**
 * Lets the page's pending queries land, inside act() so the updates they
 * make are not warned about.
 */
const settle = (ms = 50) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

/**
 * An item of a panel's Actions menu: the labelled toggle, not a row's,
 * opened once the panel's data has come.
 */
const panelAction = async (name: string) => {
  await settle();
  const toggle = await waitFor(() => {
    const found = screen
      .getAllByRole('button', { name: /Actions/ })
      // The labelled toggle, or the "⋯" it becomes at jsdom's 0px width;
      // never a row's, which carries the actions-toggle test id.
      .find(
        (button) =>
          button.textContent?.trim() === 'Actions' ||
          (button.getAttribute('data-testid') !== 'actions-toggle' &&
            !button.textContent?.trim()),
      );
    expect(found).toBeDefined();
    return found;
  });
  await userEvent.click(toggle);
  return screen.findByRole('menuitem', { name });
};

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'Lab three-tier',
  customer: 'org-1',
  project: 'p-1',
};

const canManage = vi.hoisted(() => ({ value: true }));
// A DR service or approver may request operations without managing.
const canRequest = vi.hoisted(() => ({ value: null as boolean | null }));

vi.mock('../session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCurrentInfosystem: () => ({ data: INFOSYSTEM }),
  useCanManageInfosystems: () => canManage.value,
  useCanRequestDr: () => canRequest.value ?? canManage.value,
  useUser: vi.fn(),
}));

// The page's query string: its tab and a linked operation.
const route = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock('../router', async (importOriginal) => {
  const { useCallback, useState } = await import('react');
  return {
    ...(await importOriginal<object>()),
    useRoute: () => ({ page: 'dr', params: route.params }),
    useUrlTab: (tabs: ReadonlyArray<{ key: string }>, param: string) => {
      const keys = tabs.map((tab) => tab.key);
      const [active, setActive] = useState(route.params.get(param));
      const handleSelect = useCallback((key: string) => setActive(key), []);
      return {
        activeKey: keys.includes(active) ? active : keys[0],
        handleSelect,
        defaultActiveKey: keys[0],
      };
    },
  };
});

const POLICY = {
  dr_services: [
    {
      uuid: 'u-agent',
      name: 'DR agent',
      role: 'INFOSYSTEM.DR_SERVICE',
      last_seen: '2026-11-25T00:45:00Z',
    },
  ],
  protection_status: {
    status: 'ok',
    last_backup_at: '2026-11-25T00:29:00Z',
    rpo_breached_since: null,
  },
  store: 's-1',
  profiles: ['p-1'],
  rpo: '24h',
  rto: '8h',
  consistency: 'crash',
  runbook: 'No DNS cutover.',
  created: '2026-11-24T22:54:52Z',
  modified: '2026-11-24T22:54:58Z',
};

const operation = (uuid: string, state: string, progress = 0) => ({
  uuid,
  operation: 'backup',
  state,
  stage: state === 'RUNNING' ? 'upload' : '',
  progress_percent: progress,
  requested_by_name: 'Organization Owner',
  created: '2026-11-25T00:56:00Z',
  finished_at: state === 'COMPLETED' ? '2026-11-25T01:30:00Z' : null,
  progress_detail: null,
  timing: {
    started_at: '2026-11-25T00:56:00Z',
    elapsed_seconds: 200,
    stages: [],
    artifacts: [],
    eta_seconds: null,
    estimated_end: null,
  },
});

/** The live RBD backup: first disk of seven being read, one VM of two done. */
const RUNNING = {
  ...operation('op-1', 'RUNNING', 43),
  progress_detail: {
    component: 'is-web-1',
    artifact: 'snapshots/vm/is-web-1/disk-0',
    step: 'reading',
    bytesDone: 3 * 1024 ** 3,
    bytesTotal: 10 * 1024 ** 3,
    itemsDone: 3,
    itemsTotal: 7,
  },
  timing: {
    started_at: '2026-11-25T00:56:00Z',
    elapsed_seconds: 1500,
    stages: [
      {
        stage: 'snapshot',
        started_at: '2026-11-25T00:56:01Z',
        finished_at: '2026-11-25T00:56:08Z',
        seconds: 7,
      },
      {
        stage: 'upload',
        started_at: '2026-11-25T00:56:08Z',
        finished_at: null,
        seconds: 1490,
      },
    ],
    artifacts: [
      {
        artifact: 'snapshots/vm/is-app-1/disk-0',
        component: 'is-app-1',
        started_at: '2026-11-25T00:56:08Z',
        finished_at: '2026-11-25T01:00:08Z',
        seconds: 240,
        bytes: 2 * 1024 ** 3,
        step: 'stored',
        bytes_done: 10 * 1024 ** 3,
        bytes_total: 10 * 1024 ** 3,
      },
      {
        artifact: 'snapshots/vm/is-web-1/disk-0',
        component: 'is-web-1',
        started_at: '2026-11-25T01:00:08Z',
        finished_at: null,
        seconds: 60,
        bytes: null,
        step: 'reading',
        bytes_done: 3 * 1024 ** 3,
        bytes_total: 10 * 1024 ** 3,
      },
    ],
    eta_seconds: 720,
    estimated_end: '2099-11-25T14:05:00Z',
  },
};

const openTab = (tab?: string) => {
  route.params = new URLSearchParams(tab ? { tab } : {});
};

const renderPage = () =>
  renderWithProviders(
    <Provider store={store}>
      <DrPage />
    </Provider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  canManage.value = true;
  canRequest.value = null;
  vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
    data: POLICY,
  } as any);
  vi.mocked(infosystemDrStoresList).mockResolvedValue({
    data: [{ uuid: 's-1', name: 'Lab Garage', bucket: 'drim-packages' }],
  } as any);
  vi.mocked(infosystemDrProfilesList).mockResolvedValue({
    data: [{ uuid: 'p-1', name: 'Lab DR tenant' }],
  } as any);
  vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
    data: { errors: [] },
  } as any);
  vi.mocked(infosystemEnvironmentsDrPreflightRetrieve).mockResolvedValue({
    data: { target: 'rhosp17', rows: [], blocking: 0, degraded: 0 },
  } as any);
});

describe('Disaster recovery: protection', () => {
  it('offers to set up protection while there is no policy', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: { profiles: [], created: null },
    } as any);
    openTab();
    renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Set up protection' }),
    );
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1]).toEqual(
      expect.objectContaining({
        resolve: expect.objectContaining({ infosystem: INFOSYSTEM }),
      }),
    );
  });

  it('tells a reader there is no policy, with nothing to click', async () => {
    canManage.value = false;
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: { profiles: [], created: null },
    } as any);
    openTab();
    renderPage();
    expect(
      await screen.findByText('No DR policy is set up for this infosystem.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Set up protection' }),
    ).not.toBeInTheDocument();
  });

  it('sums the policy up, with names, and edits it in a dialog', async () => {
    openTab('protection');
    renderPage();
    const summary = await screen.findByTestId('dr-policy-summary');
    await waitFor(() =>
      expect(summary).toHaveTextContent('Lab Garage (drim-packages)'),
    );
    await waitFor(() => expect(summary).toHaveTextContent('DR agent'));
    expect(summary).toHaveTextContent('Lab DR tenant');
    await userEvent.click(await panelAction('Edit'));
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1].resolve).toEqual(
      expect.objectContaining({ policy: POLICY }),
    );
  });
});

/** The protection wizard, on its first step. */
const renderPolicyWizard = (policy: object = POLICY) =>
  renderWithProviders(
    <Provider store={store}>
      <DrPolicyDialog
        resolve={{ infosystem: INFOSYSTEM as any, policy: policy as any }}
      />
    </Provider>,
  );

const nextStep = async () =>
  userEvent.click(await screen.findByRole('button', { name: /Next/ }));

/** From the first step to the objectives, the third. */
const toObjectives = async () => {
  await nextStep();
  await nextStep();
  await screen.findByLabelText('Recovery point objective');
};

/** From the objectives through the review, saving. */
const saveFromObjectives = async () => {
  await nextStep();
  await nextStep();
  await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
};

describe('Disaster recovery: policy dialog', () => {
  it('saves the fields it edits, the objectives as a number and a unit', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyUpdate).mockResolvedValue({
      data: POLICY,
    } as any);
    renderPolicyWizard();
    await toObjectives();
    const rpo = screen.getByLabelText('Recovery point objective');
    expect(rpo).toHaveValue('24');
    await userEvent.clear(rpo);
    await userEvent.type(rpo, '12');
    await saveFromObjectives();
    // The old dialog's body for the same values, with the schedule and the
    // retention the wizard edits too.
    await waitFor(() =>
      expect(infosystemEnvironmentsDrPolicyUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: {
          store: 's-1',
          profiles: ['p-1'],
          rpo: '12h',
          rto: '8h',
          validate_every: null,
          consistency: 'crash',
          schedule: '',
          retention: {},
        },
      }),
    );
  });
});

describe('Disaster recovery: restore targets', () => {
  it('keeps every restore target when saving another field', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyUpdate).mockResolvedValue({
      data: POLICY,
    } as any);
    renderPolicyWizard({ ...POLICY, profiles: ['p-1', 'p-2'] });
    await toObjectives();
    const rto = screen.getByLabelText('Recovery time objective');
    await userEvent.clear(rto);
    await userEvent.type(rto, '4');
    await saveFromObjectives();
    await waitFor(() =>
      expect(infosystemEnvironmentsDrPolicyUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: expect.objectContaining({ profiles: ['p-1', 'p-2'], rto: '4h' }),
      }),
    );
  });
});

describe('Disaster recovery: duration fields', () => {
  it('keeps the unit picked while the amount is still empty', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyUpdate).mockResolvedValue({
      data: POLICY,
    } as any);
    renderPolicyWizard({ ...POLICY, validate_every: null });
    await toObjectives();
    await userEvent.selectOptions(
      screen.getByLabelText('Unit of Validate every'),
      'days',
    );
    await userEvent.type(screen.getByLabelText('Validate every'), '2');
    await saveFromObjectives();
    await waitFor(() =>
      expect(infosystemEnvironmentsDrPolicyUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: expect.objectContaining({ validate_every: '2d' }),
      }),
    );
  });
});

describe('Disaster recovery: objectives and protection status', () => {
  it('saves another unit, and shows the refusal on the field', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyUpdate).mockRejectedValue({
      status: 400,
      rto: ['Give a duration such as 30m, 4h or 2d.'],
    });
    renderPolicyWizard();
    await toObjectives();
    await userEvent.selectOptions(
      screen.getByRole('combobox', {
        name: 'Unit of Recovery time objective',
      }),
      'd',
    );
    await saveFromObjectives();
    await waitFor(() =>
      expect(infosystemEnvironmentsDrPolicyUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ rpo: '24h', rto: '8d' }),
        }),
      ),
    );
    // The wizard goes back to the step of the refused field, which says why.
    expect(
      await screen.findByText('Give a duration such as 30m, 4h or 2d.'),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText('Recovery time objective'),
    ).toBeInTheDocument();
  });

  it('marks a stale backup red, with when the RPO was exceeded', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: {
        ...POLICY,
        protection_status: {
          status: 'stale',
          last_backup_at: '2026-11-20T00:00:00Z',
          rpo_breached_since: '2026-11-21T00:00:00Z',
        },
      },
    } as any);
    openTab('protection');
    renderPage();
    // Said once, in the Protection card: the header has no badges.
    const [card] = await screen.findAllByTestId('dr-protection-status');
    expect(screen.getAllByTestId('dr-protection-status')).toHaveLength(1);
    expect(card).toHaveAttribute('data-state', 'stale');
    expect(card).toHaveTextContent(/^RPO exceeded since .* · RPO 1 day$/);
    // No header above the tabs at all.
    expect(screen.queryByTestId('dr-header')).not.toBeInTheDocument();
  });

  it('sums up the last backup, the objectives and the last validation', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: {
        ...POLICY,
        last_validation: {
          verdict: 'inconclusive',
          finished_at: '2026-11-24T10:00:00Z',
        },
      },
    } as any);
    openTab('protection');
    renderPage();
    const summary = await screen.findByTestId('dr-policy-summary');
    expect(summary).toHaveTextContent('Last backup');
    expect(summary).toHaveTextContent('Recovery point objective:1 day');
    expect(summary).toHaveTextContent('Recovery time objective:8 hours');
    const last = within(summary).getByTestId('dr-last-validation');
    // Inconclusive does not show the system recovers: red, as a failure.
    expect(last).toHaveAttribute('data-state', 'inconclusive');
    expect(last).toHaveTextContent(/^Last validation inconclusive · /);
    expect(screen.queryByTestId('dr-header')).not.toBeInTheDocument();
  });

  it('points at the team when it has no DR service', async () => {
    // Who may change the team gets the link.
    vi.mocked(useUser).mockReturnValue({
      isStaff: true,
      permissions: [],
      roles: new Map(),
    } as any);
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: { ...POLICY, dr_services: [] },
    } as any);
    openTab('protection');
    renderPage();
    const warning = await screen.findByTestId('dr-no-service');
    expect(warning).toHaveTextContent(
      'No DR service is in the infosystem team, so the agent cannot take a backup.',
    );
    expect(
      screen.getByRole('link', {
        name: 'Add a DR service',
      }),
    ).toBeInTheDocument();
    vi.mocked(useUser).mockReturnValue({
      isStaff: false,
      permissions: [],
      roles: new Map(),
    });
  });

  it('lists both reasons in one alert when backups cannot run', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: { ...POLICY, store: null, dr_services: [] },
    } as any);
    openTab('protection');
    renderPage();
    expect(await screen.findByText('Backups cannot run')).toBeInTheDocument();
    expect(screen.getByText('No package store is chosen.')).toBeInTheDocument();
    expect(screen.queryByTestId('dr-no-service')).not.toBeInTheDocument();
  });

  it('lists the DR services, and when each was last seen', async () => {
    openTab('protection');
    renderPage();
    const services = await screen.findByTestId('dr-services');
    expect(services).toHaveTextContent('DR agent');
    expect(services).toHaveTextContent(/last seen/);
    const statuses = screen.getAllByTestId('dr-protection-status');
    expect(statuses[statuses.length - 1]).toHaveTextContent(
      /^Last backup .* · RPO 1 day$/,
    );
  });
});

describe('Disaster recovery: operations', () => {
  it('lists operations with their progress, and no backup while one runs', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([RUNNING, operation('op-0', 'COMPLETED', 100)]),
    );
    openTab('operations');
    renderPage();
    expect(await screen.findByText('43%')).toBeInTheDocument();
    expect(screen.getByTestId('dr-current-step')).toHaveTextContent(
      'is-web-1 · disk-0 · reading 3 GB of 10 GB · disk 2 of 7',
    );
    expect(screen.getByText('25m')).toBeInTheDocument();
    expect(screen.getByTestId('dr-eta')).toHaveTextContent(
      /^about 12m left, ends at /,
    );
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    // The table's own action, held while an operation runs.
    // In the table's Actions, held while an operation runs.
    expect(await panelAction('Back up now')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByRole('menuitem', { name: /Export/ }),
    ).toBeInTheDocument();
  });

  it('opens an operation to its stages, its VMs and, on request, its events', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([RUNNING]),
    );
    vi.mocked(infosystemDrOperationsCommandRetrieve).mockResolvedValue({
      data: {
        manifest: {
          spec: {
            components: [
              {
                name: 'is-app-1',
                type: 'vm',
                disks: [{ name: 'root', sizeGiB: 10 }],
              },
              {
                name: 'is-web-1',
                type: 'vm',
                disks: [{ name: 'root', sizeGiB: 10 }],
              },
              {
                name: 'is-db-1',
                type: 'vm',
                disks: [
                  { name: 'root', sizeGiB: 10 },
                  { name: 'data-0', sizeGiB: 5 },
                ],
              },
              { name: 'shared-net', type: 'network' },
            ],
          },
        },
      },
    } as any);
    vi.mocked(infosystemDrOperationsTimelineList).mockResolvedValue({
      data: [
        {
          seq: 0,
          event: 'accepted',
          stage: null,
          progress_percent: null,
          reason_code: null,
          detail: null,
          revision: null,
          emitted_at: '2026-11-25T00:56:00Z',
          received_at: '2026-11-25T00:56:01Z',
        },
      ],
    } as any);
    openTab('operations');
    renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Expand Backup' }),
    );
    const stages = await screen.findByTestId('dr-stages');
    expect(stages).toHaveTextContent('Snapshot');
    expect(stages).toHaveTextContent('7s');
    expect(stages).toHaveTextContent('Done');
    expect(stages).toHaveTextContent('In progress');
    // A standard table, not a hand-made list.
    expect(within(stages).getByRole('table')).toBeInTheDocument();

    const vms = await screen.findByTestId('dr-vms');
    await waitFor(() => expect(vms).toHaveTextContent('is-db-1'));
    // The VMs' own table; an opened VM holds one of its disks.
    const rows = within(within(vms).getAllByRole('table')[0])
      .getAllByRole('row')
      .slice(1)
      // An opened VM's disks are rows too; keep the VMs.
      .filter((row) => /is-\w+-\d/.test(row.textContent));
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/is-app-1Done1 of 110 GB2 GB4m/),
      expect.stringMatching(/is-web-1In progress0 of 110 GB/),
      // Not started: its disks' provisioned sizes all the same.
      expect.stringMatching(/is-db-1Waiting0 of 215 GB/),
    ]);
    // A VM opens to a table of its disks, the one being read with its bar.
    await userEvent.click(
      within(vms).getByRole('button', { name: 'Expand is-web-1' }),
    );
    const disk = await within(vms).findByTestId('dr-disk');
    expect(disk).toHaveTextContent('reading 3 GB of 10 GB');
    expect(within(disk).getByRole('progressbar')).toBeInTheDocument();

    const details = screen.getByTestId('dr-operation-details');
    expect(within(details).getByTestId('dr-expected-total')).toHaveTextContent(
      '4 disks · provisioned: 35 GB',
    );
    expect(details).toHaveTextContent('1 of 4 disks done');
    // The running operation's row says it too.
    expect(screen.getAllByTestId('dr-expected-total')).toHaveLength(2);
    // Networks are not VMs.
    expect(vms).not.toHaveTextContent('shared-net');
    // The events are a row action now, not part of the row.
    expect(
      screen.queryByRole('button', { name: 'Show events' }),
    ).not.toBeInTheDocument();
    expect(infosystemDrOperationsTimelineList).not.toHaveBeenCalled();
  });

  it('follows several disks read at once, each from its own progress', async () => {
    const parallel = {
      ...RUNNING,
      // The latest event is about one of them only.
      progress_detail: { ...RUNNING.progress_detail, component: 'is-db-1' },
      timing: {
        ...RUNNING.timing,
        artifacts: [
          ...RUNNING.timing.artifacts,
          {
            artifact: 'snapshots/vm/is-db-1/disk-1',
            component: 'is-db-1',
            started_at: '2026-11-25T01:00:09Z',
            finished_at: null,
            seconds: 59,
            bytes: null,
            step: 'reading',
            bytes_done: 1024 ** 3,
            bytes_total: 5 * 1024 ** 3,
          },
        ],
      },
    };
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([parallel]),
    );
    vi.mocked(infosystemDrOperationsCommandRetrieve).mockResolvedValue({
      data: {
        manifest: {
          spec: {
            components: [
              { name: 'is-app-1', type: 'vm', disks: [{ sizeGiB: 10 }] },
              { name: 'is-web-1', type: 'vm', disks: [{ sizeGiB: 10 }] },
              {
                name: 'is-db-1',
                type: 'vm',
                disks: [
                  { name: 'root', sizeGiB: 10 },
                  { name: 'data-0', sizeGiB: 5 },
                ],
              },
            ],
          },
        },
      },
    } as any);
    openTab('operations');
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId('dr-current-step')).toHaveTextContent(
        '2 disks in progress, 1 of 4 done',
      ),
    );
    // The table keeps the row open from the test before.
    const toggle = await screen.findByRole('button', {
      name: /^(Expand|Collapse) Backup$/,
    });
    if (toggle.getAttribute('aria-label') === 'Expand Backup') {
      await userEvent.click(toggle);
    }
    const vms = await screen.findByTestId('dr-vms');
    await waitFor(() => expect(vms).toHaveTextContent('is-db-1'));
    // The VMs' own table; an opened VM holds one of its disks.
    const rows = within(within(vms).getAllByRole('table')[0])
      .getAllByRole('row')
      .slice(1)
      // An opened VM's disks are rows too; keep the VMs.
      .filter((row) => /is-\w+-\d/.test(row.textContent));
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/is-app-1Done/),
      expect.stringMatching(/is-web-1In progress/),
      expect.stringMatching(/is-db-1In progress0 of 2/),
    ]);
    for (const name of ['is-web-1', 'is-db-1']) {
      const toggleVm = within(vms).queryByRole('button', {
        name: `Expand ${name}`,
      });
      if (toggleVm) await userEvent.click(toggleVm);
    }
    await waitFor(() =>
      expect(within(vms).getAllByTestId('dr-disk')).toHaveLength(3),
    );
    expect(
      within(vms)
        .getAllByTestId('dr-disk')
        .map((cell) => cell.textContent),
    ).toEqual([
      expect.stringMatching(/reading 3 GB of 10 GB/),
      expect.stringMatching(/^—$/),
      expect.stringMatching(/reading 1 GB of 5 GB/),
    ]);
    // A bar for each disk being read.
    expect(within(vms).getAllByRole('progressbar')).toHaveLength(2);
  });

  it('refreshes the header and the tables when the running operation ends', async () => {
    // The clock moves only when the test moves it, and always inside act():
    // a clock that also follows real time runs the page's polls and tooltip
    // timers outside act(), and React logs each update with its whole
    // component stack.
    vi.useFakeTimers();
    try {
      let running = true;
      vi.mocked(infosystemDrOperationsList).mockImplementation((({ query }) =>
        Promise.resolve(
          mockListResponse(
            query.state && !running
              ? []
              : [operation('op-1', running ? 'RUNNING' : 'COMPLETED', 43)],
          ),
        )) as any);
      openTab('operations');
      renderPage();
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(screen.getByText('43%')).toBeInTheDocument();
      const countCalls = vi.mocked(infosystemDrValidationsCount).mock.calls
        .length;
      const tableCalls = vi
        .mocked(infosystemDrOperationsList)
        .mock.calls.filter(([options]) => !options.query.state).length;
      running = false;
      await act(() => vi.advanceTimersByTimeAsync(10000));
      expect(
        vi.mocked(infosystemDrValidationsCount).mock.calls.length,
      ).toBeGreaterThan(countCalls);
      expect(
        vi
          .mocked(infosystemDrOperationsList)
          .mock.calls.filter(([options]) => !options.query.state).length,
      ).toBeGreaterThan(tableCalls);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aborts an operation that is still going, from its row menu', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([
        operation('op-1', 'RUNNING', 43),
        operation('op-0', 'COMPLETED', 100),
      ]),
    );
    vi.mocked(infosystemDrOperationsAbort).mockResolvedValue({
      data: {},
    } as any);
    openTab('operations');
    renderPage();
    await screen.findByText('43%');
    // Each row has a menu: its events, and Abort while it is going.
    const menus = within(screen.getByRole('table')).getAllByRole('button', {
      name: 'Actions',
    });
    expect(menus).toHaveLength(2);
    await userEvent.click(menus[1]);
    expect(
      await screen.findByRole('menuitem', { name: 'Events' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Abort' }),
    ).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(menus[0]);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Abort' }),
    );
    await waitFor(() =>
      expect(infosystemDrOperationsAbort).toHaveBeenCalledWith({
        path: { uuid: 'op-1' },
      }),
    );
  });

  it('hides the backup and the row menus from a reader', async () => {
    canManage.value = false;
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([operation('op-1', 'RUNNING', 43)]),
    );
    openTab('operations');
    renderPage();
    await screen.findByText('43%');
    // A reader sees the events, and cannot abort.
    await userEvent.click(
      within(screen.getByRole('table')).getByRole('button', {
        name: 'Actions',
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Events' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Abort' }),
    ).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(
      screen.queryByRole('menuitem', { name: 'Back up now' }),
    ).not.toBeInTheDocument();
  });
});

describe('Disaster recovery: operation details', () => {
  it.each(['backup', 'validate', 'recover'])(
    'opens the details of a %s first in its row menu',
    async (kind) => {
      const row = { ...operation('op-1', 'COMPLETED', 100), operation: kind };
      vi.mocked(infosystemDrOperationsList).mockResolvedValue(
        mockListResponse([row]),
      );
      openTab('operations');
      renderPage();
      await userEvent.click(
        await within(await screen.findByRole('table')).findByRole('button', {
          name: 'Actions',
        }),
      );
      const items = await screen.findAllByRole('menuitem');
      expect(items[0]).toHaveTextContent('Details');
      await userEvent.click(items[0]);
      expect(vi.mocked(useModal().openDialog).mock.calls.at(-1)[1]).toEqual(
        expect.objectContaining({
          resolve: { operationUuid: 'op-1', operation: row },
        }),
      );
    },
  );

  it('shows a banner over every tab while an operation waits for you', async () => {
    const waiting = {
      ...operation('op-r', 'WAITING_INPUT'),
      operation: 'recover',
      gates: [
        {
          uuid: 'run-1',
          gate: 'g-1',
          title: 'Release for recovery',
          kind: 'approval',
          state: 'pending',
          approvals_given: 1,
          approvals_required: 2,
          confirmations: [],
          you: { can_act: true, secrets: [], reason: '' },
        },
      ],
    };
    vi.mocked(infosystemDrOperationsList).mockImplementation((({ query }) =>
      Promise.resolve(mockListResponse(query?.state ? [waiting] : []))) as any);
    openTab('protection');
    renderPage();
    const banner = await screen.findByTestId('dr-active-operation');
    expect(banner).toHaveTextContent(
      'The recovery is waiting at gate Release for recovery: 1 of 2 approvals.',
    );
    expect(banner).toHaveTextContent('Your approval is needed.');
    await userEvent.click(within(banner).getByRole('button', { name: 'Open' }));
    expect(vi.mocked(useModal().openDialog).mock.calls.at(-1)[1]).toEqual(
      expect.objectContaining({
        resolve: { operationUuid: 'op-r', operation: waiting },
      }),
    );
  });

  it('shows no banner while no operation is going', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    openTab('protection');
    renderPage();
    await screen.findByRole('tab', { name: /Protection/ });
    await settle();
    expect(screen.queryByTestId('dr-active-operation')).not.toBeInTheDocument();
  });

  it('opens the details an operation link points to', async () => {
    route.params = new URLSearchParams({
      tab: 'operations',
      operation: 'op-7',
    });
    renderPage();
    await waitFor(() =>
      expect(useModal().openDialog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ resolve: { operationUuid: 'op-7' } }),
      ),
    );
  });
});

describe('Disaster recovery: packages', () => {
  it('opens a package to what it holds', async () => {
    vi.mocked(infosystemDrPackagesList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'pkg-1',
          revision: 'r-0001',
          size_bytes: 2048,
          artifacts_count: 1,
          store_name: 'Lab Garage',
          created: '2026-11-25T01:30:00Z',
        },
      ]),
    );
    vi.mocked(infosystemDrPackagesRetrieve).mockResolvedValue({
      data: {
        package_format_version: '1.0',
        index_checksum: 'abc',
        index: {
          artifacts: {
            'disks/is-app-1.qcow2': { sizeBytes: 2048, sha256: 'ff00' },
          },
        },
        manifest: {},
      },
    } as any);
    openTab('packages');
    renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Expand r-0001' }),
    );
    const details = await screen.findByTestId('dr-package-details');
    // The artifacts are a table like any other: searched, sorted, exported.
    const artifacts = await within(details).findByRole('table');
    expect(
      await within(artifacts).findByText('disks/is-app-1.qcow2'),
    ).toBeInTheDocument();
    expect(
      within(details).getByPlaceholderText('Search...'),
    ).toBeInTheDocument();
    expect(
      within(artifacts).getByRole('button', {
        name: 'Size: not sorted. Sort ascending',
      }),
    ).toBeInTheDocument();
    expect(
      within(artifacts).getByRole('button', {
        name: 'Path: not sorted. Sort ascending',
      }),
    ).toBeInTheDocument();
    // jsdom measures the page 0px wide: a phone, where Export alone is a
    // button.
    expect(
      within(details).getByRole('button', { name: 'Export' }),
    ).toBeInTheDocument();
    // Each checksum is shortened, whole on hover, and copied with a button.
    expect(
      within(details).getByRole('button', { name: 'Copy index SHA-256' }),
    ).toBeInTheDocument();
    expect(
      within(artifacts).getByRole('button', {
        name: 'Copy SHA-256 of disks/is-app-1.qcow2',
      }),
    ).toBeInTheDocument();
    expect(within(details).getAllByTitle('abc').length).toBeGreaterThan(0);
    expect(infosystemDrPackagesRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'pkg-1' },
    });
  });

  it('says when a package cannot be opened, and offers to try again', async () => {
    vi.mocked(infosystemDrPackagesList).mockResolvedValue(
      mockListResponse([
        {
          // Not the package an earlier test cached.
          uuid: 'pkg-2',
          revision: 'r-0002',
          size_bytes: 2048,
          artifacts_count: 1,
          created: '2026-11-25T01:30:00Z',
        },
      ]),
    );
    vi.mocked(infosystemDrPackagesRetrieve).mockRejectedValue({
      status: 400,
    });
    openTab('packages');
    renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Expand r-0002' }),
    );
    expect(await screen.findByText('Unable to load data.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });
});

describe('Disaster recovery: loading and empty states', () => {
  it('keeps Validate now open while the packages are still being counted', async () => {
    vi.mocked(infosystemDrPackagesCount).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    openTab('validations');
    renderPage();
    expect(await panelAction('Validate now')).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('shows no store uuid while the store names load', async () => {
    vi.mocked(infosystemDrStoresList).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    openTab('protection');
    renderPage();
    const summary = await screen.findByTestId('dr-policy-summary');
    expect(summary).toHaveTextContent('Loading…');
    expect(summary).not.toHaveTextContent('s-1');
  });

  it('takes an old link to the Pre-flight tab to the Recovery tab', async () => {
    openTab('preflight');
    renderPage();
    expect(
      await screen.findByRole('tab', { name: /Recovery/, selected: true }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: /Pre-flight/ }),
    ).not.toBeInTheDocument();
  });
});

describe('Disaster recovery: actions where they belong', () => {
  it('backs up from the Operations toolbar', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    vi.mocked(infosystemEnvironmentsDrOperation).mockResolvedValue({
      data: {},
    } as any);
    openTab('operations');
    renderPage();
    const item = await panelAction('Back up now');
    expect(item).not.toHaveAttribute('aria-disabled');
    await userEvent.click(item);
    await waitFor(() =>
      expect(infosystemEnvironmentsDrOperation).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: { operation: 'backup' },
      }),
    );
  });

  it('cannot back up without a package store, and says so', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
      data: { ...POLICY, store: null },
    } as any);
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    openTab('operations');
    renderPage();
    expect(await panelAction('Back up now')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('shares the status from the Protection card', async () => {
    openTab('protection');
    renderPage();
    await screen.findByTestId('dr-policy-summary');
    await userEvent.click(await panelAction('Share status'));
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1]).toEqual(
      expect.objectContaining({ resolve: { infosystem: INFOSYSTEM } }),
    );
  });

  it('points from no package to a backup on the Operations tab', async () => {
    vi.mocked(infosystemDrPackagesList).mockResolvedValue(mockListResponse([]));
    openTab('packages');
    renderPage();
    const empty = await screen.findByTestId('dr-packages-empty');
    expect(
      within(empty).getByRole('link', { name: 'Back up now' }),
    ).toBeInTheDocument();
  });
});

describe('Disaster recovery: mixed permissions', () => {
  it('lets one who may request operations, but not manage, back up and nothing more', async () => {
    canManage.value = false;
    canRequest.value = true;
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    openTab('protection');
    const { unmount } = renderPage();
    await screen.findByTestId('dr-policy-summary');
    // The card offers this one the manifest to read, and nothing to change.
    expect(await panelAction('Show DRIM manifest')).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Edit' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Share status' }),
    ).not.toBeInTheDocument();
    unmount();
    openTab('operations');
    renderPage();
    expect(await panelAction('Back up now')).toBeInTheDocument();
  });

  it('lets a manager who may not request operations share, but not back up', async () => {
    canRequest.value = false;
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    openTab('protection');
    const { unmount } = renderPage();
    await screen.findByTestId('dr-policy-summary');
    expect(await panelAction('Share status')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Show DRIM manifest' }),
    );
    expect(vi.mocked(useModal().openDialog).mock.calls.at(-1)[1]).toEqual({
      resolve: { infosystem: INFOSYSTEM },
      size: 'lg',
    });
    // The policy's application checks follow the summary.
    expect(screen.getByText('Application checks')).toBeInTheDocument();
    unmount();
    openTab('operations');
    renderPage();
    await screen.findByText(/No DR operation yet/);
    // Export alone: no Back up now beside it. jsdom measures the page 0px
    // wide: a phone, where Export alone is a button and there is no menu.
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Back up now' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });
});
