import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  customersUsersList,
  infosystemDrOperationsAbort,
  infosystemDrOperationsList,
  infosystemDrPackagesList,
  infosystemDrPackagesRetrieve,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemsDrManifestRetrieve,
  infosystemsDrPolicyRetrieve,
  infosystemsDrPolicyUpdate,
  infosystemsDrPreflightRetrieve,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { DrPage } from './DrPage';
import { DrPolicyDialog } from './DrPolicyDialog';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'Lab three-tier',
  customer: 'org-1',
  project: 'p-1',
};

const canManage = vi.hoisted(() => ({ value: true }));

vi.mock('../workspace/useCurrentInfosystem', () => ({
  useCurrentInfosystem: () => ({ data: INFOSYSTEM }),
}));
vi.mock('../hooks', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCanManageInfosystems: () => canManage.value,
}));

const POLICY = {
  executor: 'agent',
  agent_user: 'u-agent',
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
  executor: 'agent',
  requested_by_name: 'Organization Owner',
  created: '2026-11-25T00:56:00Z',
  finished_at: state === 'COMPLETED' ? '2026-11-25T01:30:00Z' : null,
});

const openTab = (tab?: string) =>
  vi.mocked(useCurrentStateAndParams).mockReturnValue({
    state: { name: 'infosystem.dr' },
    params: { infosystem_uuid: 'is-1', tab },
  } as any);

const renderPage = () =>
  renderWithProviders(
    <Provider store={store}>
      <DrPage />
    </Provider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  canManage.value = true;
  vi.mocked(infosystemsDrPolicyRetrieve).mockResolvedValue({
    data: POLICY,
  } as any);
  vi.mocked(infosystemDrStoresList).mockResolvedValue({
    data: [{ uuid: 's-1', name: 'Lab Garage', bucket: 'drim-packages' }],
  } as any);
  vi.mocked(infosystemDrProfilesList).mockResolvedValue({
    data: [{ uuid: 'p-1', name: 'Lab DR tenant' }],
  } as any);
  vi.mocked(customersUsersList).mockResolvedValue({
    data: [{ uuid: 'u-agent', full_name: 'DR agent' }],
  } as any);
  vi.mocked(infosystemsDrManifestRetrieve).mockResolvedValue({
    data: { errors: [] },
  } as any);
  vi.mocked(infosystemsDrPreflightRetrieve).mockResolvedValue({
    data: { target: 'rhosp17', rows: [], blocking: 0, degraded: 0 },
  } as any);
});

describe('Disaster recovery: protection', () => {
  it('offers to set up protection while there is no policy', async () => {
    vi.mocked(infosystemsDrPolicyRetrieve).mockResolvedValue({
      data: { executor: 'builtin', profiles: [], created: null },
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
    vi.mocked(infosystemsDrPolicyRetrieve).mockResolvedValue({
      data: { executor: 'builtin', profiles: [], created: null },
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
    expect(summary).toHaveTextContent('Agent');
    expect(summary).toHaveTextContent('No DNS cutover.');
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1].resolve).toEqual(
      expect.objectContaining({ policy: POLICY, agentUserName: 'DR agent' }),
    );
  });
});

describe('Disaster recovery: policy dialog', () => {
  it('saves the fields it edits, the executor and agent user included', async () => {
    vi.mocked(infosystemsDrPolicyUpdate).mockResolvedValue({
      data: POLICY,
    } as any);
    renderWithProviders(
      <DrPolicyDialog
        resolve={{
          infosystem: INFOSYSTEM as any,
          policy: POLICY as any,
          agentUserName: 'DR agent',
        }}
      />,
    );
    const rpo = screen.getByLabelText('Recovery point objective');
    await userEvent.clear(rpo);
    await userEvent.type(rpo, '12h');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemsDrPolicyUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: {
          store: 's-1',
          profiles: ['p-1'],
          rpo: '12h',
          rto: '8h',
          consistency: 'crash',
          executor: 'agent',
          agent_user: 'u-agent',
          runbook: 'No DNS cutover.',
        },
      }),
    );
  });
});

describe('Disaster recovery: operations', () => {
  it('lists operations with their progress, and no backup while one runs', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([
        operation('op-1', 'RUNNING', 43),
        operation('op-0', 'COMPLETED', 100),
      ]),
    );
    openTab('operations');
    renderPage();
    expect(await screen.findByText('43%')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeDisabled();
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
    // Only the running one has a menu.
    const menus = screen.getAllByRole('button', { name: 'Actions' });
    expect(menus).toHaveLength(1);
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
    expect(
      screen.queryByRole('button', { name: 'Back up now' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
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
    expect(details).toHaveTextContent('disks/is-app-1.qcow2');
    expect(infosystemDrPackagesRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'pkg-1' },
    });
  });
});
