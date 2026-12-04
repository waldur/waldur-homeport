import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemEnvironmentsDrManifestRetrieve,
  infosystemEnvironmentsDrPreflightRetrieve,
} from 'waldur-js-client';

import { renderWithProviders } from '../test/render';

import { describeGroup, groupPreflight, TargetFit } from './targetFit';

const row = (
  area: string,
  item: string,
  support: string,
  why = 'Attachment order is under the orchestrator’s control.',
) => ({ area, item, support, why, status: 'verified', evidence: '' });

const ROWS = [
  row('disks', 'is-db-1/disk-0/bus', 'degraded'),
  row('disks', 'is-db-1/disk-1/bus', 'degraded'),
  row('disks', 'is-app-1/disk-0/bus', 'degraded', 'Another reason.'),
  row('networks', 'lan/mtu', 'dropped', 'The target sets its own MTU.'),
  row('compute', 'is-db-1/flavor', 'faithful', ''),
  row('security_groups', 'db/egress', 'unsupported', 'No egress rules.'),
  row('startup', 'gates', 'unknown', 'The descriptor says nothing.'),
] as any[];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
    data: { manifest: {}, errors: [] },
  } as any);
  vi.mocked(infosystemEnvironmentsDrPreflightRetrieve).mockResolvedValue({
    data: { target: 'rhosp17', rows: ROWS, unverified: 21 },
  } as any);
});

describe('Target fit', () => {
  it('groups the fields by area and support, the gravest first, faithful left out', () => {
    const groups = groupPreflight(ROWS);
    expect(groups.map((group) => [group.area, group.support])).toEqual([
      ['security_groups', 'unsupported'],
      ['networks', 'dropped'],
      ['disks', 'degraded'],
      ['startup', 'unknown'],
    ]);
    const disks = groups[2];
    expect(disks.rows).toHaveLength(3);
    // The reason most of its fields give.
    expect(disks.why).toBe(
      'Attachment order is under the orchestrator’s control.',
    );
  });

  it('maps support to severity', () => {
    expect(
      groupPreflight(ROWS).map((group) => [group.support, group.variant]),
    ).toEqual([
      ['unsupported', 'error'],
      ['dropped', 'warning'],
      ['degraded', 'info'],
      ['unknown', 'info'],
    ]);
  });

  it('titles a group by its area, count and target', () => {
    const [blocking, dropped, degraded] = groupPreflight(ROWS);
    expect(describeGroup(degraded, 'rhosp17')).toBe(
      'Disks: 3 fields restored differently on rhosp17',
    );
    expect(describeGroup(dropped, 'rhosp17')).toBe(
      'Networks: 1 field is dropped on rhosp17',
    );
    expect(describeGroup(blocking, 'rhosp17')).toBe(
      'Security groups: 1 field cannot be restored on rhosp17',
    );
  });

  it('shows the groups with their fields behind a disclosure, and the unverified claims', async () => {
    renderWithProviders(<TargetFit infosystemUuid="is-1" profile="p-2" />);
    const groups = await screen.findAllByTestId('dr-target-fit-group');
    expect(groups).toHaveLength(4);
    expect(groups[0]).toHaveAttribute('data-support', 'unsupported');
    expect(groups[2]).toHaveTextContent(
      'Disks: 3 fields restored differently on rhosp17',
    );
    expect(
      screen.getByText(/fields it restores as they are are not listed/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('dr-target-fit-fields')).toBeNull();
    await userEvent.click(
      within(groups[2]).getByRole('button', { name: 'Show fields' }),
    );
    expect(
      within(groups[2]).getByTestId('dr-target-fit-fields'),
    ).toHaveTextContent('is-app-1/disk-0/bus');
    expect(screen.getByTestId('dr-target-fit-unverified')).toHaveTextContent(
      '21 claims of rhosp17 are declared but not yet verified by a validation run.',
    );
    expect(infosystemEnvironmentsDrPreflightRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
      query: { profile_uuid: 'p-2' },
    });
  });

  it('puts the manifest errors first', async () => {
    vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
      data: { manifest: null, errors: ['is-db-1 has no disk.'] },
    } as any);
    renderWithProviders(<TargetFit infosystemUuid="is-1" />);
    expect(await screen.findByTestId('dr-manifest-errors')).toHaveTextContent(
      'is-db-1 has no disk.',
    );
  });

  it('shows nothing when the target restores every field as it is', async () => {
    vi.mocked(infosystemEnvironmentsDrPreflightRetrieve).mockResolvedValue({
      data: {
        target: 'rhosp17',
        rows: [row('compute', 'flavor', 'faithful')],
        unverified: 0,
      },
    } as any);
    renderWithProviders(<TargetFit infosystemUuid="is-1" />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByTestId('dr-target-fit')).not.toBeInTheDocument();
  });
});
