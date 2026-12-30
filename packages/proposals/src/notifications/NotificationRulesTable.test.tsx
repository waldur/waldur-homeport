import { renderWithProviders } from '@/test/harness';
import { screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import { createTablesStore } from 'waldur-table';

import { notificationMatrixRows } from './matrixExport';
import { NotificationRulesTable } from './NotificationRulesTable';

const rule = (trigger: string, recipient: string) => ({
  trigger,
  recipient,
  days_before: null,
  enabled: true,
  actors: [],
  proposal_role: null,
});

const rows = notificationMatrixRows({
  steps: [
    {
      key: 'check',
      name: 'Administrative check',
      enabled: false,
      notifications: [
        rule('step_started', 'call_managers'),
        rule('step_completed', 'applicant'),
      ],
    },
  ],
} as any);

const renderTable = (props = {}) =>
  renderWithProviders(
    <Provider store={createTablesStore()}>
      <NotificationRulesTable rows={rows} {...props} />
    </Provider>,
  );

const headers = async () =>
  (await screen.findAllByRole('columnheader')).map(
    (header) => header.textContent,
  );

describe('NotificationRulesTable', () => {
  it('names the step on each event, with a column for every audience', async () => {
    renderTable();
    expect(await headers()).toHaveLength(11);
    for (const cell of screen.getAllByRole('rowheader')) {
      expect(within(cell).getByText('Administrative check')).toBeVisible();
      expect(within(cell).getByText('Disabled')).toBeVisible();
    }
  });

  it('shows the step once and only the audiences asked for', async () => {
    renderTable({
      namesStepOnce: true,
      recipients: ['applicant', 'call_managers'],
    });
    expect(await headers()).toEqual([
      'Step',
      'Event',
      'Applicant',
      'Call managers',
    ]);
    const [first, second] = screen.getAllByRole('rowheader');
    expect(within(first).getByText('Administrative check')).not.toHaveClass(
      'sr-only',
    );
    expect(within(first).getByText('Disabled')).toBeVisible();
    // Still read out with its event.
    expect(within(second).getByText('Administrative check')).toHaveClass(
      'sr-only',
    );
    expect(within(second).queryByText('Disabled')).toBeNull();
  });
});
