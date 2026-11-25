import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemDrOperationsTimelineList } from 'waldur-js-client';

import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';

import { describeFailure, DrEventsDialog, FailureLine } from './events';

const event = (seq: number, overrides: object) => ({
  seq,
  event: 'progress',
  stage: 'upload',
  progress_percent: 40,
  reason_code: null,
  detail: null,
  revision: null,
  emitted_at: `2026-11-25T01:0${seq}:00Z`,
  received_at: `2026-11-25T01:0${seq}:01Z`,
  ...overrides,
});

const EVENTS = [
  event(0, { event: 'accepted', stage: null, progress_percent: null }),
  event(1, {
    detail: {
      component: 'is-web-1',
      artifact: 'snapshots/vm/is-web-1/disk-0',
      step: 'reading',
      bytesDone: 3 * 1024 ** 3,
      bytesTotal: 10 * 1024 ** 3,
      itemsDone: 1,
      itemsTotal: 7,
    },
  }),
  event(2, {
    event: 'failed',
    reason_code: 'precondition-failed',
    detail: {
      cause: 'target-not-configured',
      profile: 'lab-dr-tenant',
      incident: 'a12c8152-0007',
    },
  }),
];

const operation = (state: string) =>
  ({
    uuid: 'op-1',
    operation: 'recover',
    state,
    reason_code: state === 'FAILED' ? 'precondition-failed' : '',
    progress_detail: null,
    created: '2026-11-25T01:00:00Z',
  }) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(infosystemDrOperationsTimelineList).mockResolvedValue({
    data: EVENTS,
  } as any);
});

describe('describeFailure', () => {
  it('says the reason, its cause, where, and the incident', () => {
    expect(describeFailure('precondition-failed', EVENTS[2].detail)).toBe(
      'precondition failed: target not configured (profile lab-dr-tenant) · incident a12c8152-0007',
    );
  });

  it('keeps causes and keys it does not know, as they are', () => {
    expect(
      describeFailure('quota-exceeded', {
        cause: 'cores_over_limit',
        limit: 'cores',
        region: 'ee-1',
        nested: { ignored: true },
      }),
    ).toBe('quota exceeded: cores over limit (limit cores, region ee-1)');
  });

  it('says nothing when nothing is known', () => {
    expect(describeFailure(null, null)).toBeNull();
  });
});

describe('The events of an operation', () => {
  const renderDialog = (state = 'FAILED') =>
    renderWithProviders(
      <Provider store={store}>
        <DrEventsDialog resolve={{ operation: operation(state) }} />
      </Provider>,
    );

  it('lists them like the audit logs, progress and failure readable', async () => {
    renderDialog();
    const table = await screen.findByRole('table');
    await within(table).findByText('Failed');
    const details = within(table).getAllByTestId('dr-event-details');
    expect(details.map((cell) => cell.textContent)).toEqual([
      'is-web-1 · snapshots/vm/is-web-1/disk-0 · reading · 3 GB of 10 GB · item 1 of 7',
      'precondition failed: target not configured (profile lab-dr-tenant) · incident a12c8152-0007',
    ]);
    expect(screen.getByPlaceholderText('Search...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export/ })).toBeInTheDocument();
    expect(infosystemDrOperationsTimelineList).toHaveBeenCalledWith({
      path: { uuid: 'op-1' },
    });
  });

  it('finds an event by what it says', async () => {
    renderDialog();
    const table = await screen.findByRole('table');
    await within(table).findByText('Failed');
    await userEvent.type(screen.getByPlaceholderText('Search...'), 'lab-dr');
    await waitFor(() =>
      expect(within(table).queryByText('Accepted')).not.toBeInTheDocument(),
    );
    expect(within(table).getByText('Failed')).toBeInTheDocument();
  });

  it('asks again while the operation is still going', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderDialog('RUNNING');
    await screen.findByRole('table');
    const calls = vi.mocked(infosystemDrOperationsTimelineList).mock.calls
      .length;
    await vi.advanceTimersByTimeAsync(10000);
    await waitFor(() =>
      expect(
        vi.mocked(infosystemDrOperationsTimelineList).mock.calls.length,
      ).toBeGreaterThan(calls),
    );
    vi.useRealTimers();
  });
});

describe('FailureLine', () => {
  it('says why a failed operation failed, from its last failed event', async () => {
    renderWithProviders(<FailureLine row={operation('FAILED')} />);
    // The operation's own reason first, then the cause from its event.
    await waitFor(() =>
      expect(screen.getByTestId('dr-failure-reason')).toHaveTextContent(
        'precondition failed: target not configured (profile lab-dr-tenant) · incident a12c8152-0007',
      ),
    );
  });

  it('says nothing for an operation that did not fail', () => {
    renderWithProviders(<FailureLine row={operation('COMPLETED')} />);
    expect(screen.queryByTestId('dr-failure-reason')).not.toBeInTheDocument();
    expect(infosystemDrOperationsTimelineList).not.toHaveBeenCalled();
  });
});
