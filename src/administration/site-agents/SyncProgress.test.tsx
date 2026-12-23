import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResourceSyncProgress } from 'waldur-js-client';

import { DASH_ESCAPE_CODE } from '@/table/constants';

import { SyncProgressCell, SyncProgressDetails } from './SyncProgress';

const sync: ResourceSyncProgress = {
  status: 'behind',
  total: 246,
  synced: 40,
  synced_last_hour: 9,
  unconfirmed: 169,
  due: 37,
  last_requested_at: '2026-12-22T10:00:00Z',
  last_synced_at: null,
};

const renderDetails = (overrides: Partial<ResourceSyncProgress> = {}) =>
  render(
    <SyncProgressDetails row={{ sync: { ...sync, ...overrides } } as any} />,
  );

describe('SyncProgressCell', () => {
  it('shows the status and the progress', () => {
    render(<SyncProgressCell sync={sync} />);

    expect(screen.getByText('Behind')).toBeInTheDocument();
    expect(screen.getByText('40 of 246')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it.each([
    ['up_to_date', 'Up to date'],
    ['stalled', 'Stalled'],
  ] as const)('labels the status %s as %s', (status, label) => {
    render(<SyncProgressCell sync={{ ...sync, status }} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('shows no progress for an offering without resources', () => {
    render(
      <SyncProgressCell
        sync={{ ...sync, status: 'up_to_date', total: 0, synced: 0 }}
      />,
    );

    expect(screen.getByText('Up to date')).toBeInTheDocument();
    expect(screen.queryByText('0 of 0')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows a dash for a status it does not know', () => {
    render(<SyncProgressCell sync={{ ...sync, status: 'paused' as any }} />);

    expect(screen.getByText(DASH_ESCAPE_CODE)).toBeInTheDocument();
  });
});

describe('SyncProgressDetails', () => {
  it('shows the numbers behind the progress', () => {
    const { container } = renderDetails();

    expect(screen.getByText('40 of 246')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(screen.getByText('169')).toBeInTheDocument();
    expect(screen.getByText('37')).toBeInTheDocument();
    expect(screen.getAllByText('None yet')).toHaveLength(1);
    expect(container).toHaveTextContent(/Last sync:?\s*None yet/);
  });

  it('is left out for an offering no agent serves', () => {
    const { container } = renderDetails({ status: 'not_served' });

    expect(container).toBeEmptyDOMElement();
  });
});
