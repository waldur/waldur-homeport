import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsList,
  infosystemEnvironmentsDrPolicyUpdate,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { useUser } from '../session';
import { renderWithProviders, testStore as store } from '../test/render';
import { openAndSelectOption } from '../test/select';
import { mockListResponse } from '../test/utils';

import { ApplicationChecksTable, refusalToErrors, toCheck } from './checks';

// The session the app's gate loads: the user and the organization are
// set by each test.
vi.mock('../session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useUser: vi.fn(),
  useCustomer: vi.fn(),
}));

const INFOSYSTEM = { uuid: 'is-1', name: 'Lab', customer: 'org-1' } as any;

const TCP = {
  type: 'tcp',
  from: 'is-app-1',
  target: 'is-db-1:5432',
  expect: 'reachable',
};
const SCRIPT = { type: 'script', script: 'pg_isready', runOn: 'is-db-1' };

const POLICY = {
  store: 's-1',
  profiles: ['p-1'],
  rpo: '4h',
  rto: '8h',
  validate_every: '7d',
  consistency: 'crash',
  application_checks: [TCP, SCRIPT],
  created: '2026-11-24T22:54:52Z',
} as any;

const renderTable = (canManage = true) =>
  renderWithProviders(
    <Provider store={store}>
      <ApplicationChecksTable
        infosystem={INFOSYSTEM}
        policy={POLICY}
        canManage={canManage}
      />
    </Provider>,
  );

/** The dialog the table asked for, rendered as the modal would render it. */
const renderOpenedDialog = () => {
  const [component, options] = vi
    .mocked(useModal().openDialog)
    .mock.calls.at(-1);
  const Dialog = component as any;
  return renderWithProviders(
    <Provider store={store}>
      <Dialog resolve={options.resolve} />
    </Provider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useUser).mockReturnValue({
    isStaff: true,
    permissions: [],
    roles: new Map(),
  } as any);
  vi.mocked(infosystemComponentsList).mockResolvedValue(
    mockListResponse([{ name: 'is-app-1' }, { name: 'is-db-1' }]),
  );
  vi.mocked(infosystemEnvironmentsDrPolicyUpdate).mockResolvedValue({
    data: {},
  } as any);
});

describe('Application checks', () => {
  it('lists the checks with their target and expectation', async () => {
    renderTable();
    const table = await screen.findByRole('table');
    await within(table).findByText('TCP connection');
    expect(table).toHaveTextContent('is-app-1 → is-db-1:5432');
    expect(table).toHaveTextContent('Reachable');
    expect(table).toHaveTextContent('runs on is-db-1');
    expect(table).toHaveTextContent('Exits successfully');
  });

  it('adds an HTTP check, saving the whole policy with the list', async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(await screen.findByRole('button', { name: 'Add check' }));
    renderOpenedDialog();
    await openAndSelectOption(user, 'Type', 'HTTP request');
    await openAndSelectOption(user, 'Component', 'is-app-1');
    await user.type(screen.getByLabelText(/Port/), '8080');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemEnvironmentsDrPolicyUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: {
          store: 's-1',
          profiles: ['p-1'],
          rpo: '4h',
          rto: '8h',
          validate_every: '7d',
          consistency: 'crash',
          application_checks: [
            TCP,
            SCRIPT,
            { type: 'http', target: 'is-app-1:8080', expectStatus: 200 },
          ],
        },
      }),
    );
  });

  it('puts a refusal of the edited check on its field, the rest above', () => {
    const errors = refusalToErrors(
      {
        response: { status: 400, data: {} },
        data: {
          application_checks: [
            '2/expectStatus: 99 is less than the minimum of 100',
            '0/target: is-gone is not a component',
          ],
        },
      },
      2,
    );
    expect(errors.expectStatus).toBe('99 is less than the minimum of 100');
    expect(Object.values(errors)).toContain('is-gone is not a component');
    expect(errors.target).toBeUndefined();
  });

  it('shows the server refusal on the dialog field', async () => {
    vi.mocked(infosystemEnvironmentsDrPolicyUpdate).mockRejectedValue({
      response: { status: 400, data: {} },
      data: {
        application_checks: ['2/target: is-gone is not a component'],
      },
    });
    const user = userEvent.setup();
    renderTable();
    await user.click(await screen.findByRole('button', { name: 'Add check' }));
    renderOpenedDialog();
    await openAndSelectOption(user, 'Component', 'is-app-1');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('is-gone is not a component'),
    ).toBeInTheDocument();
  });

  it('keeps script checks to the organization', async () => {
    vi.mocked(useUser).mockReturnValue({
      isStaff: false,
      permissions: [],
      roles: new Map(),
    } as any);
    const user = userEvent.setup();
    renderTable();
    const table = await screen.findByRole('table');
    const rows = await within(table).findAllByRole('button', {
      name: 'Actions',
    });
    await user.click(rows[1]);
    expect(
      await screen.findByRole('menuitem', { name: 'Edit' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Add check' }));
    renderOpenedDialog();
    expect(
      screen.getByText(/Only the organization adds or changes script checks/),
    ).toBeInTheDocument();
  });

  it('deletes a check once confirmed, keeping the others', async () => {
    const user = userEvent.setup();
    renderTable();
    const table = await screen.findByRole('table');
    const rows = await within(table).findAllByRole('button', {
      name: 'Actions',
    });
    await user.click(rows[0]);
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() =>
      expect(infosystemEnvironmentsDrPolicyUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: expect.objectContaining({ application_checks: [SCRIPT] }),
      }),
    );
  });

  it('shows a reader the checks without Add or row actions', async () => {
    renderTable(false);
    const table = await screen.findByRole('table');
    await within(table).findByText('TCP connection');
    expect(
      screen.queryByRole('button', { name: 'Add check' }),
    ).not.toBeInTheDocument();
    expect(
      within(table).queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });

  it('writes only the keys of the chosen type', () => {
    const base = {
      component: 'is-db-1',
      port: '5432',
      from: 'is-app-1',
      expect: 'blocked',
      expectStatus: 200,
      condition: 'Available',
      script: 'true',
      runOn: 'is-db-1',
      timeoutSeconds: '',
    };
    expect(toCheck({ ...base, type: 'tcp' })).toEqual({
      type: 'tcp',
      target: 'is-db-1:5432',
      from: 'is-app-1',
      expect: 'blocked',
    });
    expect(toCheck({ ...base, type: 'vm-running' })).toEqual({
      type: 'vm-running',
      target: 'is-db-1',
    });
    expect(toCheck({ ...base, type: 'script', timeoutSeconds: 30 })).toEqual({
      type: 'script',
      script: 'true',
      runOn: 'is-db-1',
      timeoutSeconds: 30,
    });
    expect(toCheck({ ...base, type: 'k8s-workload-ready' })).toEqual({
      type: 'k8s-workload-ready',
      target: 'is-db-1',
      condition: 'Available',
    });
  });
});
