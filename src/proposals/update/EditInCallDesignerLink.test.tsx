import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useQuickShortcuts } from '@/navigation/useQuickShortcuts';

import {
  callDesignerNoticeTitle,
  EditInCallDesignerLink,
} from './EditInCallDesignerLink';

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

describe('EditInCallDesignerLink', () => {
  beforeEach(() => offer('call-designer'));

  it('opens the app on the call', () => {
    render(
      <EditInCallDesignerLink
        call={{
          uuid: 'call-1',
          compliance_checklist: 'form-1',
          has_proposals: false,
        }}
      />,
    );
    expect(
      screen
        .getByRole('link', { name: /Edit in Call designer/ })
        .getAttribute('href'),
    ).toBe('/call-designer/?call=call-1');
  });

  it('is hidden from users who are not offered the app', () => {
    offer('provider-calls');
    render(
      <EditInCallDesignerLink
        call={{
          uuid: 'call-1',
          compliance_checklist: 'form-1',
          has_proposals: false,
        }}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('starts a form while the call has none', () => {
    render(
      <EditInCallDesignerLink
        call={{
          uuid: 'call-1',
          compliance_checklist: null,
          has_proposals: false,
        }}
      />,
    );
    expect(
      screen
        .getByRole('link', { name: /Start in Call designer/ })
        .getAttribute('href'),
    ).toBe('/call-designer/?call=call-1');
  });

  it('is hidden when the call has proposals and no form', () => {
    render(
      <EditInCallDesignerLink
        call={{
          uuid: 'call-1',
          compliance_checklist: null,
          has_proposals: true,
        }}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('still edits the form once the call has proposals', () => {
    render(
      <EditInCallDesignerLink
        call={{
          uuid: 'call-1',
          compliance_checklist: 'form-1',
          has_proposals: true,
        }}
      />,
    );
    expect(
      screen.getByRole('link', { name: /Edit in Call designer/ }),
    ).toBeTruthy();
  });
});

describe('callDesignerNoticeTitle', () => {
  const call = (fields: {
    compliance_checklist?: string | null;
    compliance_checklist_shared?: boolean | null;
    has_proposals?: boolean;
  }) => ({
    compliance_checklist: 'form-1',
    compliance_checklist_shared: false,
    has_proposals: false,
    ...fields,
  });

  it('offers both ways to give a call without a form one', () => {
    expect(
      callDesignerNoticeTitle(call({ compliance_checklist: null })),
    ).toMatch(/Choose a ready form below, or start a form of the call’s own/);
  });

  it('points to a copy of a shared form', () => {
    expect(
      callDesignerNoticeTitle(call({ compliance_checklist_shared: true })),
    ).toMatch(/make a copy of the call’s own/);
  });

  it('offers no copy once the call has proposals', () => {
    expect(
      callDesignerNoticeTitle(
        call({ compliance_checklist_shared: true, has_proposals: true }),
      ),
    ).toMatch(/only staff can change its questions/);
  });

  it('says where the call’s own form is edited', () => {
    expect(callDesignerNoticeTitle(call({}))).toBe(
      'The questions of the application form are edited in Call designer.',
    );
  });
});
