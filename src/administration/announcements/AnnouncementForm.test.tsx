import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { AnnouncementForm } from './AnnouncementForm';

vi.mock('@/modal/useManagedMutation', () => ({
  useManagedMutation: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ children, footer }: any) => (
    <div>
      {children}
      {footer}
    </div>
  ),
}));

const full = {
  uuid: 'a1',
  type: 'info',
  active_from: '2026-12-01T10:00:00Z',
  active_to: '2026-12-31T10:00:00Z',
  description: 'Maintenance',
};

const submit = () => screen.getByRole('button', { name: /create|edit/i });

describe('AnnouncementForm required fields', () => {
  it('disables Create on an empty form', () => {
    renderWithProviders(<AnnouncementForm resolve={{ refetch: vi.fn() }} />);
    expect(submit()).toBeDisabled();
  });

  it.each(['type', 'active_from', 'active_to', 'description'])(
    'disables Edit when %s is missing',
    (field) => {
      const announcement = { ...full, [field]: undefined };
      renderWithProviders(
        <AnnouncementForm resolve={{ announcement, refetch: vi.fn() }} />,
      );
      expect(submit()).toBeDisabled();
    },
  );

  it('enables Edit when every required field is set', () => {
    renderWithProviders(
      <AnnouncementForm resolve={{ announcement: full, refetch: vi.fn() }} />,
    );
    expect(submit()).toBeEnabled();
  });
});
