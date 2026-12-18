import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrPackagesList,
  infosystemDrProfilesList,
  infosystemEnvironmentsDrManifestRetrieve,
  infosystemEnvironmentsDrOperation,
  infosystemEnvironmentsDrPreflightRetrieve,
  infosystemEnvironmentsDrPlanRetrieve,
  infosystemEnvironmentsDrRecoveryPlanRetrieve,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { setRoles } from '../session';
import { renderWithProviders, testStore as store } from '../test/render';
import { openAndSelectOption } from '../test/select';
import { mockListResponse } from '../test/utils';

import { groupGaps, RecoverWizard } from './RecoverWizard';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'Lab three-tier',
  customer: 'org-1',
} as any;

const POLICY = {
  profiles: ['p-1', 'p-2'],
  created: '2026-11-24T22:54:52Z',
} as any;

const GAPS = [
  {
    kind: 'secret-without-source',
    subject: 'vault-unseal',
    detail: 'No secret gate has custodians confirm this secret.',
  },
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
];

const RECOVERY_PLAN = {
  source: 'package',
  revision: '2026-11-25T00-35-55Z',
  target: 'rhosp17',
  stages: [],
  estimate_seconds: 0,
  rto_seconds: 28800,
  within_rto: true,
  gaps: GAPS,
  errors: [] as string[],
};

const DR_PLAN = {
  operation: 'recover',
  available: true,
  unavailable_reason: '',
  rto_seconds: 28800,
  total_seconds: 2160,
  rows: [
    {
      type: 'gate',
      key: 'gate:g-release',
      stage: 'transfer',
      gate: {
        uuid: 'g-release',
        title: 'Release for recovery',
        kind: 'approval',
        approvals_required: 2,
        is_enabled: true,
      },
    },
    {
      type: 'gate',
      key: 'gate:g-off',
      stage: 'transfer',
      gate: {
        uuid: 'g-off',
        title: 'Switched off',
        kind: 'manual',
        is_enabled: false,
      },
    },
    {
      type: 'step',
      key: 'transfer',
      stage: 'transfer',
      title: 'Transfer the package',
      level: null,
      phase: null,
      components: [],
      estimate_seconds: 2160,
    },
  ],
  slots: [],
  findings: [],
};

const mockPlans = (recoveryPlan: object = RECOVERY_PLAN) => {
  vi.mocked(infosystemEnvironmentsDrPlanRetrieve).mockResolvedValue({
    data: DR_PLAN,
  } as any);
  vi.mocked(infosystemEnvironmentsDrRecoveryPlanRetrieve).mockResolvedValue({
    data: recoveryPlan,
  } as any);
};

const renderWizard = () =>
  renderWithProviders(
    <Provider store={store}>
      <RecoverWizard
        resolve={{
          infosystem: INFOSYSTEM,
          policy: POLICY,
          canManage: true,
          revision: '2026-11-25T00-35-55Z',
        }}
      />
    </Provider>,
  );

const next = () =>
  userEvent.click(screen.getByRole('button', { name: /Next/ }));

beforeEach(() => {
  vi.clearAllMocks();
  setRoles([] as any);
  mockPlans();
  vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
    data: { manifest: {}, errors: [] },
  } as any);
  vi.mocked(infosystemEnvironmentsDrPreflightRetrieve).mockResolvedValue({
    data: { target: 'rhosp17', rows: [], unverified: 0 },
  } as any);
  vi.mocked(infosystemDrPackagesList).mockResolvedValue(
    mockListResponse([
      {
        uuid: 'pkg-2',
        revision: '2026-11-25T00-35-55Z',
        created: '2026-11-25T00:40:00Z',
      },
      {
        uuid: 'pkg-1',
        revision: '2026-11-24T00-35-55Z',
        created: '2026-11-24T00:40:00Z',
      },
    ]),
  );
  vi.mocked(infosystemDrProfilesList).mockResolvedValue(
    mockListResponse([
      { uuid: 'p-1', name: 'Lab OpenStack' },
      { uuid: 'p-2', name: 'Second site' },
    ]),
  );
});

describe('Recover wizard', () => {
  it('starts on the package and target, with what it restores onto', async () => {
    renderWizard();
    expect(
      await screen.findByTestId('recover-wizard-target'),
    ).toHaveTextContent('rhosp17');
    expect(screen.getByText('Lab OpenStack')).toBeInTheDocument();
  });

  it('reviews the gaps, unchecked components in one row, with their fixes', async () => {
    renderWizard();
    await screen.findByTestId('recover-wizard-target');
    await next();
    await screen.findByTestId('recovery-gaps');
    const gaps = screen.getAllByTestId('recovery-gap');
    expect(gaps).toHaveLength(2);
    expect(gaps[1]).toHaveTextContent(
      'Components without checks: is-db-1, is-web-1',
    );
    await userEvent.click(
      within(gaps[0]).getByRole('button', { name: 'Add a secret gate' }),
    );
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1].resolve).toEqual(
      expect.objectContaining({
        preset: expect.objectContaining({
          kind: 'secret',
          secret_names: ['vault-unseal'],
        }),
      }),
    );
  });

  it('lists the enabled gates the recovery stops at, and the estimate', async () => {
    renderWizard();
    await screen.findByTestId('recover-wizard-target');
    await next();
    const gates = await screen.findAllByTestId('recover-wizard-gate');
    expect(gates).toHaveLength(1);
    expect(gates[0]).toHaveTextContent('Release for recovery');
    expect(gates[0]).toHaveTextContent('2 approvals from DR approvers');
    expect(screen.getByTestId('dr-plan-estimate')).toHaveTextContent(
      'Estimated 36m of 8h RTO',
    );
  });

  it('cannot go past a plan that cannot be worked out', async () => {
    mockPlans({ ...RECOVERY_PLAN, errors: ['The manifest has no component.'] });
    renderWizard();
    await screen.findByTestId('recover-wizard-target');
    await next();
    expect(
      await screen.findByTestId('recover-wizard-errors'),
    ).toHaveTextContent('The manifest has no component.');
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
  });

  it('cannot go past a target that cannot restore part of the system', async () => {
    vi.mocked(infosystemEnvironmentsDrPreflightRetrieve).mockResolvedValue({
      data: {
        target: 'rhosp17',
        rows: [
          {
            area: 'security_groups',
            item: 'db/egress',
            support: 'unsupported',
            why: 'No egress rules.',
            status: 'verified',
            evidence: '',
          },
        ],
        unverified: 0,
      },
    } as any);
    renderWizard();
    await screen.findByTestId('recover-wizard-target');
    await next();
    expect(
      await screen.findByText(
        'Security groups: 1 field cannot be restored on rhosp17',
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled(),
    );
    expect(infosystemEnvironmentsDrPreflightRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
      query: { profile_uuid: 'p-1' },
    });
  });

  it('confirms and requests the recovery of the chosen package onto the chosen profile', async () => {
    vi.mocked(infosystemEnvironmentsDrOperation).mockResolvedValue({
      data: {},
    } as any);
    const user = userEvent.setup();
    renderWizard();
    await screen.findByTestId('recover-wizard-target');
    await openAndSelectOption(user, 'Package', /2026-11-24T00-35-55Z/);
    await openAndSelectOption(user, 'Target profile', 'Second site');
    await next();
    await screen.findByTestId('recover-wizard-gates');
    await next();
    const summary = await screen.findByTestId('recover-wizard-summary');
    expect(summary).toHaveTextContent('2026-11-24T00-35-55Z');
    expect(summary).toHaveTextContent('Second site');
    expect(screen.getByTestId('recover-wizard-confirmation')).toHaveTextContent(
      'Recover the infosystem onto rhosp17 from revision 2026-11-24T00-35-55Z?',
    );
    expect(infosystemEnvironmentsDrOperation).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Recover' }));
    await waitFor(() =>
      expect(infosystemEnvironmentsDrOperation).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: {
          operation: 'recover',
          revision: '2026-11-24T00-35-55Z',
          profile: 'p-2',
        },
      }),
    );
    // The plan is worked out for the chosen profile.
    expect(infosystemEnvironmentsDrRecoveryPlanRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
      query: { profile_uuid: 'p-2' },
    });
  });

  it('groups only when there are several unchecked components', () => {
    expect(groupGaps([GAPS[0]] as any)).toEqual([GAPS[0]]);
    expect(groupGaps(GAPS as any).map((gap) => gap.subject)).toEqual([
      'vault-unseal',
      'is-db-1, is-web-1',
    ]);
  });
});
