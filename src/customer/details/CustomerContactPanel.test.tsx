import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customersContact } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { EditFieldDialog } from '@/form/EditFieldDialog';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';
import { useSetCustomer, useUser } from '@/workspace/hooks';

import { CustomerContactPanel } from './CustomerContactPanel';

vi.mock('@/permissions/hasPermission', () => ({
  hasPermission: vi.fn(() => true),
}));

const mockCustomer = {
  uuid: 'customer-uuid',
  email: 'old@example.com',
  phone_number: '',
  contact_details: '',
  homepage: '',
  notification_emails: [],
} as any;

// The panel is typed as a tab-slot component, so the shared `callback` prop is
// required by the interface even though this panel owns its own persistence and
// ignores it — mirror the real tab system by passing a stub.
const renderPanel = (customer = mockCustomer) =>
  renderWithProviders(
    <CustomerContactPanel customer={customer} callback={vi.fn()} />,
  );

describe('CustomerContactPanel', () => {
  const originalInvoicesConfig = ENV.plugins.WALDUR_INVOICES;

  afterEach(() => {
    ENV.plugins.WALDUR_INVOICES = originalInvoicesConfig;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-1' } as any);
    vi.mocked(useSetCustomer).mockReturnValue(vi.fn());
    vi.mocked(hasPermission).mockReturnValue(true);
    ENV.plugins.WALDUR_INVOICES = { SEND_CUSTOMER_INVOICES: false };
  });

  it('renders all contact field labels', () => {
    renderPanel();

    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Phone number')).toBeInTheDocument();
    expect(screen.getByText('Contact details')).toBeInTheDocument();
    expect(screen.getByText('Homepage')).toBeInTheDocument();
    expect(screen.getByText('Notification emails')).toBeInTheDocument();
  });

  describe('invoice emails', () => {
    it('is shown when the deployment sends invoices by email', () => {
      ENV.plugins.WALDUR_INVOICES = { SEND_CUSTOMER_INVOICES: true };
      renderPanel();

      expect(screen.getByText('Invoice emails')).toBeInTheDocument();
    });

    it('is shown when staff enabled sending invoices on finalization', () => {
      const original = ENV.plugins.WALDUR_CORE;
      ENV.plugins.WALDUR_CORE = {
        ...original,
        SEND_INVOICES_ON_FINALIZATION: true,
      };
      try {
        renderPanel();
        expect(screen.getByText('Invoice emails')).toBeInTheDocument();
      } finally {
        ENV.plugins.WALDUR_CORE = original;
      }
    });

    it('is hidden when invoices are not sent by email', () => {
      renderPanel();

      expect(screen.queryByText('Invoice emails')).not.toBeInTheDocument();
    });

    it('stays visible while a list is set, even when invoices are not sent by email', () => {
      renderPanel({ ...mockCustomer, invoice_emails: 'billing@example.com' });

      expect(screen.getByText('Invoice emails')).toBeInTheDocument();
    });

    it('is shown to staff even when invoices are not sent by email', () => {
      vi.mocked(useUser).mockReturnValue({
        uuid: 'user-1',
        is_staff: true,
      } as any);
      renderPanel();

      expect(screen.getByText('Invoice emails')).toBeInTheDocument();
    });
  });

  describe('permissions', () => {
    it('gates edit buttons on the CONTACT_UPDATE permission', () => {
      renderPanel();

      expect(hasPermission).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          permission: PermissionEnum.CUSTOMER_CONTACT_UPDATE,
          customerId: 'customer-uuid',
        }),
      );
    });

    it('shows edit buttons when the user may update contact details', () => {
      vi.mocked(hasPermission).mockReturnValue(true);
      renderPanel();

      const editButtons = screen.getAllByTestId(/^edit-/);
      expect(editButtons.length).toBeGreaterThan(0);
    });

    it('hides edit buttons when the user may not update contact details', () => {
      vi.mocked(hasPermission).mockReturnValue(false);
      renderPanel();

      expect(screen.queryAllByRole('button')).toHaveLength(0);
    });
  });

  describe('edit flow', () => {
    const openNotificationEmailsDialog = async (
      user: ReturnType<typeof userEvent.setup>,
    ) => {
      const { openDialog } = useModal();
      vi.mocked(openDialog).mockClear();
      const labelElement = screen.getByText('Notification emails');
      // eslint-disable-next-line testing-library/no-node-access
      const rowElement = labelElement.closest('[data-slot="property-item"]');
      const editButton = within(rowElement as HTMLElement).getByTestId(
        'edit-notification_emails',
      );
      await user.click(editButton);
      const resolveProps = vi.mocked(openDialog).mock.calls[0][1].resolve;
      expect(resolveProps.name).toBe('notification_emails');
      renderWithProviders(<EditFieldDialog resolve={resolveProps} />);
    };

    it('notifies the user with the offending address and skips the request for an invalid email', async () => {
      const user = userEvent.setup();
      renderPanel();
      await openNotificationEmailsDialog(user);

      await user.type(screen.getByRole('textbox'), 'notanemail');
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() =>
        expect(useNotify().showError).toHaveBeenCalledWith(
          'Invalid email: notanemail',
        ),
      );
      expect(customersContact).not.toHaveBeenCalled();
    });

    it('submits valid notification emails without raising a notification', async () => {
      const user = userEvent.setup();
      vi.mocked(customersContact).mockResolvedValue({ data: {} } as any);
      renderPanel();
      await openNotificationEmailsDialog(user);

      await user.type(screen.getByRole('textbox'), 'ops@example.com');
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() =>
        expect(customersContact).toHaveBeenCalledWith({
          path: { uuid: 'customer-uuid' },
          body: expect.objectContaining({
            notification_emails: 'ops@example.com',
          }),
        }),
      );
      expect(useNotify().showError).not.toHaveBeenCalled();
    });

    it('saves through the dedicated contact endpoint and merges the result', async () => {
      const user = userEvent.setup();
      const { openDialog } = useModal();
      const setCustomer = vi.fn();
      vi.mocked(useSetCustomer).mockReturnValue(setCustomer);

      vi.mocked(customersContact).mockResolvedValue({
        data: { email: 'new@example.com' },
      } as any);

      renderPanel();

      vi.mocked(openDialog).mockClear();

      const labelElement = screen.getByText('Email');
      // eslint-disable-next-line testing-library/no-node-access
      const rowElement = labelElement.closest('[data-slot="property-item"]');
      const editButton = within(rowElement as HTMLElement).getByTestId(
        'edit-email',
      );

      await user.click(editButton);
      const resolveProps = vi.mocked(openDialog).mock.calls[0][1].resolve;
      expect(resolveProps.name).toBe('email');

      renderWithProviders(<EditFieldDialog resolve={resolveProps} />);

      const input = screen.getByRole('textbox');
      await user.clear(input);
      await user.type(input, 'new@example.com');

      const confirmButton = screen.getByRole('button', { name: 'Confirm' });
      await waitFor(() => expect(confirmButton).toBeEnabled());
      await user.click(confirmButton);

      await waitFor(() => {
        expect(customersContact).toHaveBeenCalledWith({
          path: { uuid: 'customer-uuid' },
          body: expect.objectContaining({ email: 'new@example.com' }),
        });
      });

      // The contact endpoint returns only contact fields, so the panel must
      // merge them onto the existing customer instead of replacing it.
      await waitFor(() => {
        expect(setCustomer).toHaveBeenCalledWith(
          expect.objectContaining({
            uuid: 'customer-uuid',
            email: 'new@example.com',
          }),
        );
      });
    });
  });
});
