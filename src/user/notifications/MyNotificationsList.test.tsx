import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MyNotification, myNotificationsVisit } from 'waldur-js-client';

import { renderTable } from '@/table/testUtils';

import { MyNotificationsList } from './MyNotificationsList';

// Serves the row renderTable sets; no request fires.
vi.mock(
  'waldur-table/src/useTableQuery',
  () => import('@/table/mockTableQuery'),
);

vi.mocked(myNotificationsVisit).mockResolvedValue(undefined);

const row: Partial<MyNotification> = {
  uuid: 'n1',
  created: '2026-12-13T10:00:00Z',
  notification_key: 'marketplace.notification_order_completed',
  status: 'sent',
  subject: 'Your order is done',
  seen_at: null,
  scope_type: null,
  scope_uuid: '',
};

const renderList = (overrides: Partial<MyNotification> = {}) =>
  renderTable(MyNotificationsList, 'MyNotifications', '0', {
    ...row,
    ...overrides,
  });

describe('MyNotificationsList', () => {
  it('shows an unopened notification as unread, with its kind', () => {
    renderList();
    expect(screen.getByText('Your order is done')).toBeInTheDocument();
    expect(screen.getByText('Unread')).toBeInTheDocument();
    expect(screen.getByText('Orders')).toBeInTheDocument();
  });

  it('shows an opened notification as read', () => {
    renderList({ seen_at: '2026-12-13T11:00:00Z' });
    expect(screen.getByText('Read')).toBeInTheDocument();
  });

  it('shows mail from the email log, which has no key, as Other', () => {
    renderList({ notification_key: '' });
    expect(screen.getByText('Other')).toBeInTheDocument();
  });

  it('labels mail matched by address', () => {
    renderList({ matched_by_address: true });
    expect(screen.getByText('Address match')).toBeInTheDocument();
  });

  it('does not label a notification recorded for the user', () => {
    renderList({ matched_by_address: false });
    expect(screen.queryByText('Address match')).not.toBeInTheDocument();
  });
});
