import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemEnvironmentsDrManifestRetrieve,
  infosystemEnvironmentsDrPreflightRetrieve,
  infosystemEnvironmentsDrPlanRetrieve,
  infosystemEnvironmentsDrRecoveryPlanRetrieve,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { renderWithProviders, testStore as store } from '../test/render';

import { countFindings } from './findings';
import { FindingsDialog } from './FindingsDialog';
import { GateDialog } from './gates';

const INFOSYSTEM = { uuid: 'is-1', name: 'Lab', customer: 'org-1' } as any;

const GATE = {
  uuid: 'g-runbook',
  title: 'Runbook',
  kind: 'manual',
  operation: 'recover',
  is_enabled: true,
};

const PLAN = {
  operation: 'recover',
  available: true,
  unavailable_reason: '',
  rto_seconds: 28800,
  total_seconds: 1000,
  rows: [
    { type: 'gate', key: 'gate:g-runbook', stage: 'handover', gate: GATE },
  ],
  slots: [],
  findings: [
    {
      code: 'timeout-over-rto',
      severity: 'warning',
      message: 'A recovery that waits at gate Runbook misses the RTO.',
      gate: 'g-runbook',
    },
    {
      code: 'no-roles',
      severity: 'info',
      message: 'Nobody holds the owner role.',
      gate: null,
    },
  ],
};

const row = (area: string, support: string) => ({
  area,
  item: `${area}/x`,
  support,
  why: 'A reason.',
  status: 'verified',
  evidence: '',
});

const PREFLIGHT = {
  target: 'rhosp17',
  rows: [
    row('disks', 'degraded'),
    row('networks', 'dropped'),
    row('security_groups', 'unsupported'),
    row('compute', 'faithful'),
  ],
  unverified: 21,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(infosystemEnvironmentsDrPlanRetrieve).mockResolvedValue({
    data: PLAN,
  } as any);
  vi.mocked(infosystemEnvironmentsDrRecoveryPlanRetrieve).mockResolvedValue({
    data: PLAN,
  } as any);
  vi.mocked(infosystemEnvironmentsDrPreflightRetrieve).mockResolvedValue({
    data: PREFLIGHT,
  } as any);
  vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
    data: { manifest: {}, errors: ['is-db-1 has no disk.'] },
  } as any);
});

describe('Findings', () => {
  it('counts the findings by severity', () => {
    expect(
      countFindings(PLAN.findings as any, {
        groups: [
          { variant: 'error' },
          { variant: 'warning' },
          { variant: 'info' },
          { variant: 'info' },
        ] as any,
        unverified: 21,
        target: 'rhosp17',
        manifestErrors: ['a', 'b'],
      }),
    ).toEqual({
      // Two manifest errors and the unrestorable group.
      error: 3,
      // The plan's warning and the dropped group.
      warning: 2,
      // The plan's note, two groups, and the unverified claims as one.
      info: 4,
    });
    expect(countFindings([])).toEqual({ error: 0, warning: 0, info: 0 });
  });

  it('lists every finding in sections, with their counts', async () => {
    renderWithProviders(
      <Provider store={store}>
        <FindingsDialog
          resolve={{ infosystem: INFOSYSTEM, operation: 'recover' }}
        />
      </Provider>,
    );
    const plan = await screen.findByTestId('dr-findings-plan');
    expect(
      within(plan).getByTestId('dr-findings-plan-count'),
    ).toHaveTextContent('2');
    expect(within(plan).getAllByTestId('dr-plan-finding')).toHaveLength(2);
    const fit = await screen.findByTestId('dr-findings-fit');
    // Three groups and the unverified claims.
    expect(within(fit).getByTestId('dr-findings-fit-count')).toHaveTextContent(
      '4',
    );
    expect(within(fit).getAllByTestId('dr-target-fit-group')).toHaveLength(3);
    expect(
      within(fit).getByTestId('dr-target-fit-unverified'),
    ).toBeInTheDocument();
    expect(
      within(fit).getByText(/fields it restores as they are are not listed/),
    ).toBeInTheDocument();
    expect(await screen.findByTestId('dr-findings-manifest')).toHaveTextContent(
      'is-db-1 has no disk.',
    );
  });

  it("opens a gate's dialog from a finding about it", async () => {
    renderWithProviders(
      <Provider store={store}>
        <FindingsDialog
          resolve={{ infosystem: INFOSYSTEM, operation: 'recover' }}
        />
      </Provider>,
    );
    const plan = await screen.findByTestId('dr-findings-plan');
    const buttons = within(plan).getAllByRole('button', {
      name: 'Configure gate',
    });
    // Only the finding about a gate offers it.
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0]);
    expect(useModal().closeDialog).toHaveBeenCalled();
    expect(vi.mocked(useModal().openDialog).mock.calls.at(-1)).toEqual([
      GateDialog,
      expect.objectContaining({
        resolve: expect.objectContaining({ gate: GATE, operation: 'recover' }),
      }),
    ]);
  });
});
