import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
  infosystemsCreate,
  infosystemsDiscover,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { InfosystemCreateWizard } from './InfosystemCreateWizard';

const discovery = {
  suggestions: [
    {
      name: 'etax-web',
      role: 'application',
      selector: {
        type: 'resource',
        offering_uuid: 'vm',
        name_glob: 'etax-web-*',
      },
      expected_min: 2,
      expected_max: 2,
      offering_uuid: 'vm',
      offering_name: 'Virtual machine',
      resources: [
        {
          uuid: 'r1',
          name: 'etax-web-1',
          state: 'OK',
          project_name: 'Tax',
          plan_name: 'Small',
        },
      ],
    },
    {
      name: 'etax-db',
      role: 'database',
      selector: { type: 'manual' },
      expected_min: 1,
      expected_max: 1,
      offering_uuid: 'db',
      offering_name: 'Database',
      resources: [
        {
          uuid: 'd1',
          name: 'etax-db-main',
          state: 'OK',
          project_name: 'Tax',
          plan_name: 'Small',
        },
      ],
    },
  ],
  held: [
    {
      uuid: 'h1',
      name: 'shared-lb',
      state: 'OK',
      project_name: 'Tax',
      plan_name: 'Small',
      component_name: 'lb',
      infosystem_name: 'e-Customs',
      infosystem_uuid: 'is-9',
    },
  ],
};

const renderWizard = () =>
  renderWithProviders(
    <InfosystemCreateWizard resolve={{ customer: { uuid: 'org-1' } }} />,
  );

const next = () =>
  userEvent.click(screen.getByRole('button', { name: 'Next' }));

describe('InfosystemCreateWizard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemsDiscover).mockResolvedValue({
      data: discovery,
    } as any);
    vi.mocked(infosystemsCreate).mockResolvedValue({
      data: { uuid: 'is-new', name: 'e-Tax' },
    } as any);
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemComponentsBind).mockResolvedValue({} as any);
  });

  it('creates the infosystem with the chosen components', async () => {
    renderWizard();
    await userEvent.type(screen.getByLabelText(/Name/), 'e-Tax');
    await next();

    // Discover: both suggestions, and what others hold, read-only.
    expect(
      await screen.findByText('Name matches etax-web-* on Virtual machine'),
    ).toBeInTheDocument();
    expect(screen.getByText('Bound by hand: etax-db-main')).toBeInTheDocument();
    expect(screen.getByText('e-Customs')).toBeInTheDocument();
    expect(infosystemsDiscover).toHaveBeenCalledWith({
      body: { customer: 'org-1', project: null },
    });
    await next();

    // Review, then create.
    expect(await screen.findByText('etax-web')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(useRouter().stateService.go).toHaveBeenCalledWith(
        'infosystem.components',
        { infosystem_uuid: 'is-new' },
      ),
    );
    expect(infosystemsCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({ name: 'e-Tax', customer: 'org-1' }),
    });
    expect(infosystemComponentsCreate).toHaveBeenCalledTimes(2);
    expect(infosystemComponentsBind).toHaveBeenCalledWith({
      path: { uuid: 'c-etax-db' },
      body: { resource: 'd1' },
    });
  });

  it('creates only the infosystem when discovery is skipped', async () => {
    renderWizard();
    await userEvent.type(screen.getByLabelText(/Name/), 'e-Tax');
    await next();
    await screen.findByText('Name matches etax-web-* on Virtual machine');
    await userEvent.click(
      screen.getByRole('button', { name: /Skip — add components later/ }),
    );
    expect(
      await screen.findByText('None for now: components can be added later.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(infosystemsCreate).toHaveBeenCalled());
    expect(infosystemComponentsCreate).not.toHaveBeenCalled();
  });

  it('keeps the infosystem and says so when a component fails', async () => {
    vi.mocked(infosystemComponentsCreate)
      .mockResolvedValueOnce({ data: { uuid: 'c-1' } } as any)
      .mockRejectedValueOnce({ name: ['Name is taken.'] });
    renderWizard();
    await userEvent.type(screen.getByLabelText(/Name/), 'e-Tax');
    await next();
    await screen.findByText('Name matches etax-web-* on Virtual machine');
    await next();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create' }),
    );

    expect(
      await screen.findByText(
        'The infosystem was created, but some components were not added.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Name is taken/)).toBeInTheDocument();
    expect(useRouter().stateService.go).not.toHaveBeenCalled();
    // Pressing on does not create it a second time.
    await userEvent.click(
      screen.getByRole('button', { name: 'Open infosystem' }),
    );
    expect(infosystemsCreate).toHaveBeenCalledTimes(1);
    expect(useRouter().stateService.go).toHaveBeenCalledWith(
      'infosystem.components',
      { infosystem_uuid: 'is-new' },
    );
  });
});
