import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrProfilesCreate,
  infosystemDrProfilesList,
  infosystemDrStoresCreate,
  infosystemDrStoresDestroy,
  infosystemDrStoresList,
  infosystemDrStoresPartialUpdate,
  infosystemEnvironmentsDrPolicyRetrieve,
  infosystemEnvironmentsList,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { useCustomer } from '../../session';
import { renderWithProviders, testStore as store } from '../../test/render';
import { mockListResponse } from '../../test/utils';
import { DrPolicyDialog } from '../DrPolicyDialog';

import { DrSettingsPage } from './DrSettingsPage';
import { StoreWizard } from './StoreWizard';
import { TargetWizard } from './TargetWizard';

// The session the app's gate loads: the user and the organization are
// set by each test.
vi.mock('../../session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useUser: vi.fn(),
  useCustomer: vi.fn(),
}));

const STORE = {
  uuid: 's-1',
  name: 'Lab Garage',
  customer: 'org-1',
  endpoint: 'https://s3.lab',
  bucket: 'dr',
  region: '',
  access_key: 'AKIA',
  verify_ssl: true,
  encryption: 'none',
  object_lock_days: null,
};
const SPARE = { ...STORE, uuid: 's-2', name: 'Spare', bucket: 'spare' };
const TARGET = {
  uuid: 'p-1',
  name: 'Lab DR tenant',
  customer: 'org-1',
  target_offering: null,
  target_project: null,
  platform: {},
  networks: {},
};

const render = (ui) =>
  renderWithProviders(<Provider store={store}>{ui}</Provider>);

const next = async () =>
  userEvent.click(await screen.findByRole('button', { name: /Next/ }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCustomer).mockReturnValue({ uuid: 'org-1' } as any);
  vi.mocked(infosystemDrStoresList).mockResolvedValue(
    mockListResponse([STORE, SPARE]),
  );
  vi.mocked(infosystemDrProfilesList).mockResolvedValue(
    mockListResponse([TARGET]),
  );
  vi.mocked(infosystemEnvironmentsList).mockResolvedValue(
    mockListResponse([{ uuid: 'is-1', name: 'Lab three-tier' }]),
  );
  vi.mocked(infosystemEnvironmentsDrPolicyRetrieve).mockResolvedValue({
    data: {
      created: '2026-11-24T00:00:00Z',
      store: 's-1',
      profiles: ['p-1'],
    },
  } as any);
});

describe('Store wizard', () => {
  it('adds a store step by step, the secret key in the body', async () => {
    vi.mocked(infosystemDrStoresCreate).mockResolvedValue({
      data: { ...STORE, uuid: 's-new' },
    } as any);
    const user = userEvent.setup();
    render(<StoreWizard resolve={{ customer: 'org-1' }} />);
    await user.type(screen.getByLabelText(/^Name/), 'Garage');
    await user.type(screen.getByLabelText(/^Endpoint/), 'https://s3.lab');
    await user.type(screen.getByLabelText(/^Bucket/), 'dr');
    await next();
    await user.type(await screen.findByLabelText(/^Access key/), 'AKIA');
    await user.type(screen.getByLabelText(/^Secret key/), 's3cret');
    await next();
    await user.type(await screen.findByLabelText(/^Object lock/), '30');
    await next();
    expect(await screen.findByTestId('dr-store-review')).toHaveTextContent(
      'Garage',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemDrStoresCreate).toHaveBeenCalledWith({
        body: {
          customer: 'org-1',
          name: 'Garage',
          endpoint: 'https://s3.lab',
          region: '',
          bucket: 'dr',
          verify_ssl: true,
          access_key: 'AKIA',
          secret_key: 's3cret',
          encryption: 'none',
          object_lock_days: 30,
        },
      }),
    );
  });

  it('keeps the stored secret key when it is left empty on an edit', async () => {
    vi.mocked(infosystemDrStoresPartialUpdate).mockResolvedValue({
      data: STORE,
    } as any);
    const user = userEvent.setup();
    render(
      <StoreWizard resolve={{ customer: 'org-1', store: STORE as any }} />,
    );
    await next();
    expect(
      await screen.findByText('Leave empty to keep the stored one.'),
    ).toBeInTheDocument();
    await next();
    await next();
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemDrStoresPartialUpdate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(infosystemDrStoresPartialUpdate).mock
      .calls[0][0] as any;
    expect(body).not.toHaveProperty('secret_key');
    expect(body).not.toHaveProperty('customer');
    expect(body.name).toBe('Lab Garage');
  });

  it('goes back to the step of a refused field', async () => {
    vi.mocked(infosystemDrStoresPartialUpdate).mockRejectedValue({
      status: 400,
      endpoint: ['Not an S3 endpoint the portal may reach.'],
    });
    const user = userEvent.setup();
    render(
      <StoreWizard resolve={{ customer: 'org-1', store: STORE as any }} />,
    );
    await next();
    await next();
    await next();
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Not an S3 endpoint the portal may reach.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Endpoint/)).toBeInTheDocument();
  });
});

describe('Target wizard', () => {
  it('adds a target with its landing zones and networks', async () => {
    vi.mocked(infosystemDrProfilesCreate).mockResolvedValue({
      data: TARGET,
    } as any);
    const user = userEvent.setup();
    render(<TargetWizard resolve={{ customer: 'org-1' }} />);
    expect(
      screen.getByText(/A recovery and a validation rebuild the system here/),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Name/), 'DR site');
    await next();
    await user.click(
      (await screen.findAllByRole('button', { name: 'Insert the example' }))[0],
    );
    await next();
    expect(await screen.findByTestId('dr-target-review')).toHaveTextContent(
      'vm',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(infosystemDrProfilesCreate).toHaveBeenCalledWith({
        body: {
          customer: 'org-1',
          name: 'DR site',
          target_offering: null,
          target_project: null,
          platform: { vm: { provider: 'openstack', region: 'RegionOne' } },
          networks: {},
        },
      }),
    );
  });

  it('refuses landing zones that are not JSON', async () => {
    const user = userEvent.setup();
    render(<TargetWizard resolve={{ customer: 'org-1' }} />);
    await user.type(screen.getByLabelText(/^Name/), 'DR site');
    await next();
    await user.type(await screen.findByLabelText(/^Landing zones/), 'vm: x');
    await next();
    expect(await screen.findByText('Not valid JSON.')).toBeInTheDocument();
    expect(screen.queryByTestId('dr-target-review')).not.toBeInTheDocument();
  });
});

describe('Disaster recovery settings', () => {
  it('lists the stores and targets with what uses them', async () => {
    render(<DrSettingsPage />);
    const settings = await screen.findByTestId('dr-settings');
    const [stores, targets] = await waitFor(() => {
      const tables = within(settings).getAllByRole('table');
      expect(tables).toHaveLength(2);
      return tables;
    });
    await within(stores).findByText('Lab Garage');
    await waitFor(() => expect(stores).toHaveTextContent('1 infosystem'));
    expect(stores).toHaveTextContent('Spare');
    expect(targets).toHaveTextContent('Lab DR tenant');
  });

  it('keeps a store in use from being deleted, and deletes one that is not', async () => {
    vi.mocked(infosystemDrStoresDestroy).mockResolvedValue({ data: {} } as any);
    const user = userEvent.setup();
    render(<DrSettingsPage />);
    const settings = await screen.findByTestId('dr-settings');
    const [stores] = await within(settings).findAllByRole('table');
    await waitFor(() => expect(stores).toHaveTextContent('1 infosystem'));
    const menus = within(stores).getAllByRole('button', { name: 'Actions' });
    await user.click(menus[0]);
    expect(
      await screen.findByRole('menuitem', { name: 'Delete' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    await user.click(menus[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() =>
      expect(infosystemDrStoresDestroy).toHaveBeenCalledWith({
        path: { uuid: 's-2' },
      }),
    );
  });
});

describe('Protection wizard: creating on the way', () => {
  const POLICY = {
    created: '2026-11-24T00:00:00Z',
    store: null,
    profiles: [],
    consistency: 'crash',
  };
  const INFOSYSTEM = { uuid: 'is-1', name: 'Lab', customer: 'org-1' };

  it('creates a store and comes back with it chosen', async () => {
    const user = userEvent.setup();
    render(
      <DrPolicyDialog
        resolve={{ infosystem: INFOSYSTEM as any, policy: POLICY as any }}
      />,
    );
    await user.click(
      await screen.findByRole('button', { name: 'Create store' }),
    );
    const [component, options] = vi
      .mocked(useModal().openDialog)
      .mock.calls.at(-1);
    expect(component).toBe(StoreWizard);
    expect(options.resolve.customer).toBe('org-1');
    // The store wizard is done: the protection wizard opens again.
    options.resolve.onDone({ ...STORE, uuid: 's-2' });
    const [reopened, reopenedOptions] = vi
      .mocked(useModal().openDialog)
      .mock.calls.at(-1);
    expect(reopened).toBe(DrPolicyDialog);
    expect(reopenedOptions.resolve.draft.store).toBe('s-2');
    expect(reopenedOptions.resolve.initialStep).toBe(0);
  });

  it('opens again on the step it was left at, with the new store chosen', async () => {
    render(
      <DrPolicyDialog
        resolve={{
          infosystem: INFOSYSTEM as any,
          policy: POLICY as any,
          draft: {
            store: 's-2',
            profiles: [],
            rpo: '',
            rto: '',
            validate_every: '',
            consistency: 'crash',
            schedule: '',
            retention_hourly: '',
            retention_daily: '',
            retention_weekly: '',
            retention_monthly: '',
          },
          initialStep: 0,
        }}
      />,
    );
    expect(await screen.findByText('Spare (spare)')).toBeInTheDocument();
  });

  it('creates a target and adds it to the end of the targets', async () => {
    const user = userEvent.setup();
    render(
      <DrPolicyDialog
        resolve={{
          infosystem: INFOSYSTEM as any,
          policy: { ...POLICY, profiles: ['p-1'] } as any,
        }}
      />,
    );
    await next();
    await user.click(
      await screen.findByRole('button', { name: 'Create target' }),
    );
    const [component, options] = vi
      .mocked(useModal().openDialog)
      .mock.calls.at(-1);
    expect(component).toBe(TargetWizard);
    options.resolve.onDone({ ...TARGET, uuid: 'p-new' });
    const [, reopenedOptions] = vi
      .mocked(useModal().openDialog)
      .mock.calls.at(-1);
    expect(reopenedOptions.resolve.draft.profiles).toEqual(['p-1', 'p-new']);
    expect(reopenedOptions.resolve.initialStep).toBe(1);
  });
});
