import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemEnvironmentsCreate,
  infosystemsCreate,
} from 'waldur-js-client';

import { router } from '@/router';
import { renderWithProviders } from '@/test/harness';

import {
  AddInfosystemWizard,
  createInfosystem,
  environmentName,
  validateEnvironments,
} from './AddInfosystemWizard';

// The router is mocked for every test (test/mocks/router.js).
const go = vi.mocked(router.stateService.go);

const values = {
  name: 'Population register',
  description: 'Who lives where',
  state: 'draft' as const,
  environments: [
    { kind: 'production' as const, availability_target: 99.9 },
    {
      kind: 'test' as const,
      name: 'Acceptance',
      project: { uuid: 'p-2', name: 'Testing' },
    },
  ],
};

beforeEach(() => {
  vi.mocked(infosystemsCreate).mockReset();
  vi.mocked(infosystemEnvironmentsCreate).mockReset();
  go.mockReset();
  vi.mocked(infosystemsCreate).mockResolvedValue({
    data: { uuid: 'is-1', name: 'Population register' },
  } as any);
  vi.mocked(infosystemEnvironmentsCreate).mockResolvedValue({
    data: {},
  } as any);
});

describe('environmentName', () => {
  it('names an unnamed environment after its kind', () => {
    expect(environmentName({ kind: 'staging' })).toBe('Staging');
    expect(environmentName({ kind: 'staging', name: '  ' })).toBe('Staging');
    expect(environmentName({ kind: 'staging', name: 'Pre-prod' })).toBe(
      'Pre-prod',
    );
  });
});

describe('validateEnvironments', () => {
  it('asks for at least one environment', () => {
    expect(validateEnvironments([])).toBeTruthy();
  });

  it('refuses two environments of the same name, an empty one counting as its kind', () => {
    expect(
      validateEnvironments([
        { kind: 'test' },
        { kind: 'development', name: 'test' },
      ]),
    ).toBeTruthy();
    expect(
      validateEnvironments([{ kind: 'test' }, { kind: 'production' }]),
    ).toBeUndefined();
  });
});

describe('createInfosystem', () => {
  it('creates the infosystem, then each environment in it', async () => {
    const created = await createInfosystem(values, 'org-1');
    expect(infosystemsCreate).toHaveBeenCalledWith({
      body: {
        name: 'Population register',
        description: 'Who lives where',
        customer: 'org-1',
      },
    });
    expect(vi.mocked(infosystemEnvironmentsCreate).mock.calls).toEqual([
      [
        {
          body: {
            infosystem: 'is-1',
            kind: 'production',
            name: 'Production',
            project: null,
            state: 'draft',
            availability_target: '99.9',
          },
        },
      ],
      [
        {
          body: {
            infosystem: 'is-1',
            kind: 'test',
            name: 'Acceptance',
            project: 'p-2',
            state: 'draft',
            availability_target: null,
          },
        },
      ],
    ]);
    expect(created.failed).toEqual([]);
  });

  it('keeps the infosystem and names the environments that failed', async () => {
    vi.mocked(infosystemEnvironmentsCreate)
      .mockResolvedValueOnce({ data: {} } as any)
      .mockRejectedValueOnce(new Error('400'));
    const created = await createInfosystem(values, 'org-1');
    expect(created.infosystem.uuid).toBe('is-1');
    expect(created.failed).toEqual(['Acceptance']);
  });
});

describe('AddInfosystemWizard', () => {
  it('walks through the steps and creates two environments', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <AddInfosystemWizard resolve={{ customer: { uuid: 'org-1' } }} />,
    );
    await user.type(
      await screen.findByRole('textbox', { name: /Name/ }),
      'Population register',
    );
    await user.click(screen.getByTestId('wizard-submit-btn'));

    // Production is there from the start; one click adds Staging.
    await user.click(await screen.findByRole('button', { name: 'Staging' }));
    await user.click(screen.getByTestId('wizard-submit-btn'));

    expect(await screen.findByText('Review')).toBeInTheDocument();
    await user.click(screen.getByTestId('wizard-submit-btn'));

    await waitFor(() =>
      expect(infosystemEnvironmentsCreate).toHaveBeenCalledTimes(2),
    );
    expect(
      vi
        .mocked(infosystemEnvironmentsCreate)
        .mock.calls.map(([options]) => options.body.name),
    ).toEqual(['Production', 'Staging']);
    expect(go).toHaveBeenCalledWith('infosystem-system.dashboard', {
      uuid: 'is-1',
    });
  });
});
