import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useQuickShortcuts } from '@/navigation/useQuickShortcuts';

import { EditInCallFormsLink } from './EditInCallFormsLink';

vi.mock('@/navigation/useQuickShortcuts', () => ({
  useQuickShortcuts: vi.fn(),
}));

const offer = (...keys: string[]) =>
  vi.mocked(useQuickShortcuts).mockReturnValue({
    apps: keys.map((key) => ({
      key,
      title: key,
      description: '',
      href: `/${key}/`,
    })),
    links: [],
  });

describe('EditInCallFormsLink', () => {
  beforeEach(() => offer('call-forms'));

  it('opens the app on the call', () => {
    render(
      <EditInCallFormsLink
        call={{ uuid: 'call-1', compliance_checklist: 'form-1' }}
      />,
    );
    expect(
      screen
        .getByRole('link', { name: /Edit in Call forms/ })
        .getAttribute('href'),
    ).toBe('/call-forms/?call=call-1');
  });

  it('is hidden from users who are not offered the app', () => {
    offer('provider-calls');
    render(
      <EditInCallFormsLink
        call={{ uuid: 'call-1', compliance_checklist: 'form-1' }}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('is hidden while the call has no form', () => {
    render(
      <EditInCallFormsLink
        call={{ uuid: 'call-1', compliance_checklist: null }}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });
});
