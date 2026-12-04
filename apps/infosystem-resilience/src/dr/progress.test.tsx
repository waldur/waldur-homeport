import { screen } from '@testing-library/react';
import { DateTime } from 'luxon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDayMonthTime, formatTime } from 'waldur-i18n-runtime';
import { infosystemDrOperationsCommandRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '../test/render';

import { EtaCell, ProgressCell } from './progress';

const running = (end: string) =>
  ({
    uuid: 'op-1',
    state: 'RUNNING',
    timing: { eta_seconds: 600, estimated_end: end },
  }) as any;

describe('EtaCell', () => {
  it('gives the time alone for an end later today', () => {
    // Noon today, whatever the hour the test runs at.
    const end = DateTime.now().set({ hour: 12, minute: 0 }).toISO();
    renderWithProviders(<EtaCell row={running(end)} />);
    expect(screen.getByTestId('dr-eta')).toHaveTextContent(
      `about 10m left, ends at ${formatTime(end)}`,
    );
  });

  it('gives the day too for an end on another day', () => {
    const end = DateTime.now().plus({ days: 2 }).toISO();
    renderWithProviders(<EtaCell row={running(end)} />);
    expect(screen.getByTestId('dr-eta')).toHaveTextContent(
      `ends at ${formatDayMonthTime(end)}`,
    );
  });

  it('says nothing once the operation has ended', () => {
    const end = DateTime.now().toISO();
    renderWithProviders(
      <EtaCell row={{ ...running(end), state: 'COMPLETED' }} />,
    );
    expect(screen.queryByTestId('dr-eta')).not.toBeInTheDocument();
  });
});

/** A manifest of seven disks, as the lab infosystem has. */
const MANIFEST = {
  manifest: {
    spec: {
      components: Array.from({ length: 7 }, (_, index) => ({
        name: `is-vm-${index}`,
        type: 'vm',
        disks: [{ name: 'root', sizeGiB: 10 }],
      })),
    },
  },
};

const validation = (overrides: object) =>
  ({
    uuid: 'op-v',
    operation: 'validate',
    state: 'RUNNING',
    stage: 'restore',
    progress_percent: 12,
    timing: {
      // Every file of the package being checked, disks and their metadata.
      artifacts: [
        ...Array.from({ length: 7 }, (_, index) => ({
          component: `is-vm-${index}`,
          artifact: `snapshots/vm/is-vm-${index}/disk-0`,
          started_at: '2026-11-25T12:00:00Z',
          finished_at: null,
        })),
        ...Array.from({ length: 12 }, (_, index) => ({
          component: `is-vm-${index % 7}`,
          artifact: `snapshots/vm/is-vm-${index % 7}/disk-0.meta.json`,
          started_at: '2026-11-25T12:00:00Z',
          finished_at: null,
        })),
      ],
      stages: [],
    },
    ...overrides,
  }) as any;

describe('ProgressCell', () => {
  beforeEach(() => {
    vi.mocked(infosystemDrOperationsCommandRetrieve).mockResolvedValue({
      data: MANIFEST,
    } as any);
  });

  it('says a validation checks the package files, not disks', async () => {
    renderWithProviders(
      <ProgressCell
        row={validation({
          progress_detail: {
            step: 'reading',
            artifact: 'snapshots/vm/is-web-2/disk-0.meta.json',
            itemsDone: 11,
            itemsTotal: 19,
          },
        })}
      />,
    );
    const step = await screen.findByTestId('dr-current-step');
    expect(step).toHaveTextContent(
      'Checking the package: 11 of 19 files · disk-0.meta.json',
    );
    expect(step).not.toHaveTextContent(/disks? (in progress|\d+ of)/);
  });

  it('says a validation runs its checks', async () => {
    renderWithProviders(
      <ProgressCell
        row={validation({
          stage: 'verify',
          progress_detail: { itemsDone: 29, itemsTotal: 63 },
        })}
      />,
    );
    const step = await screen.findByTestId('dr-current-step');
    expect(step).toHaveTextContent('Checks: 29 of 63');
    expect(step).not.toHaveTextContent('disk');
  });

  it('counts only disk images as the disks of a backup', async () => {
    renderWithProviders(
      <ProgressCell
        row={validation({
          operation: 'backup',
          stage: 'upload',
          progress_detail: null,
        })}
      />,
    );
    // Seven disks read at once, their metadata files not among them.
    expect(
      await screen.findByText('7 disks in progress, 0 of 7 done'),
    ).toBeInTheDocument();
  });
});
