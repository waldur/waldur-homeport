import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  externalLinksList,
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsList,
  proposalProtectedCallsRetrieve,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { App } from './App';
import { formHref, replace } from './router';

const page = (data: unknown[]) =>
  ({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

const call = (uuid: string, name: string, form?: string) => ({
  uuid,
  name,
  manager_uuid: 'organizer-1',
  customer_uuid: 'customer-1',
  compliance_checklist: form ?? null,
  compliance_checklist_name: form ? `Form of ${name}` : undefined,
});

const CALLS = [
  call('autumn', 'Autumn call', 'form-1'),
  call('reviewed', 'Call I review', 'form-1'),
  call('spring', 'Spring call'),
];

const managerOf = (...uuids: string[]) =>
  uuids.map((scope_uuid) => ({
    role_name: 'CALL.MANAGER',
    scope_type: 'call',
    scope_uuid,
    expiration_time: null,
  }));

const signIn = (permissions: object[]) =>
  vi.mocked(usersMeRetrieve).mockResolvedValue({
    data: {
      uuid: 'user-1',
      is_staff: false,
      permissions,
      micro_apps: { 'call-forms': true },
    },
  } as any);

// The test setup mocks window.location, which the History API leaves alone.
const setUrl = (url: string) => {
  window.location.href = new URL(url, 'http://localhost/').href;
};

const renderApp = (callUuid?: string) => {
  replace(formHref(callUuid));
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Provider store={createTablesStore()}>
        <App />
      </Provider>
    </QueryClientProvider>,
  );
};

/** Coming back to the app's browser tab. */
const returnToTab = () =>
  act(() => {
    window.dispatchEvent(new Event('visibilitychange'));
  });

const callInUrl = () => new URLSearchParams(window.location.search).get('call');

describe('Call forms', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window.history, 'pushState').mockImplementation((_s, _t, url) =>
      setUrl(String(url)),
    );
    vi.spyOn(window.history, 'replaceState').mockImplementation((_s, _t, url) =>
      setUrl(String(url)),
    );
    signIn([
      ...managerOf('autumn', 'spring'),
      { ...managerOf('reviewed')[0], role_name: 'CALL.REVIEWER' },
    ]);
    vi.mocked(rolesList).mockResolvedValue(
      page([
        { name: 'CALL.MANAGER', permissions: ['CALL.UPDATE'] },
        { name: 'CALL.REVIEWER', permissions: ['CALL.LIST'] },
      ]),
    );
    vi.mocked(externalLinksList).mockResolvedValue(page([]));
    vi.mocked(proposalProtectedCallsList).mockResolvedValue(page(CALLS));
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { has_proposals: false },
    } as any);
    vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    ).mockResolvedValue(page([{ uuid: 'form-1', questions_count: 12 }]));
  });

  afterEach(() => {
    setUrl('/');
    vi.restoreAllMocks();
  });

  it('opens the first call, puts it in the URL and shows its form', async () => {
    renderApp();
    expect(await screen.findByText('Form of Autumn call')).toBeTruthy();
    expect(await screen.findByText('12')).toBeTruthy();
    expect(callInUrl()).toBe('autumn');
  });

  it('asks for draft and active calls only', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    expect(
      vi.mocked(proposalProtectedCallsList).mock.calls[0][0].query.state,
    ).toEqual(['draft', 'active']);
  });

  it('opens the call named in the URL, and says when it has no form', async () => {
    renderApp('spring');
    expect(await screen.findByText('This call has no form')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Open call configuration' })
        .getAttribute('href'),
    ).toContain('/call/spring/edit/?tab=general-config');
    expect(callInUrl()).toBe('spring');
  });

  it('does not send the user to a form picker the portal has locked', async () => {
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { has_proposals: true },
    } as any);
    renderApp('spring');
    expect(await screen.findByText(/can no longer be chosen/)).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'Open call configuration' }),
    ).toBeNull();
  });

  it('offers no form picker while it cannot tell whether one is locked', async () => {
    vi.mocked(proposalProtectedCallsRetrieve).mockRejectedValueOnce(
      new Error('502'),
    );
    renderApp('spring');
    expect(await screen.findByText(/could not be checked/)).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'Open call configuration' }),
    ).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('link', { name: 'Open call configuration' }),
    ).toBeTruthy();
  });

  it('lists only the calls the user may update, and switches between them', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    await userEvent.click(screen.getByRole('button', { name: /Autumn call/ }));
    expect(
      (await screen.findAllByRole('menuitemradio')).map(
        (item) => item.textContent,
      ),
    ).toEqual(['Autumn call', 'Spring call']);

    await userEvent.click(
      screen.getByRole('menuitemradio', { name: 'Spring call' }),
    );
    expect(await screen.findByText('This call has no form')).toBeTruthy();
    expect(callInUrl()).toBe('spring');

    // A history entry of its own, so Back returns to the previous call.
    expect(window.history.pushState).toHaveBeenCalledTimes(1);
  });

  it('tells calls with the same name apart', async () => {
    const annual = (uuid: string, organization: string) => ({
      ...call(uuid, 'Annual call'),
      slug: `annual-${uuid}`,
      customer_uuid: organization,
      customer_name: organization,
    });
    signIn(managerOf('1', '2', '3', 'spring'));
    vi.mocked(proposalProtectedCallsList).mockResolvedValue(
      page([
        annual('1', 'Council A'),
        annual('2', 'Council B'),
        annual('3', 'Council B'),
        call('spring', 'Spring call'),
      ]),
    );
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: /Council A/ }),
    );
    expect(
      screen.getAllByRole('menuitemradio').map((item) => item.textContent),
    ).toEqual([
      'Annual call (Council A)',
      'Annual call (Council B, annual-2)',
      'Annual call (Council B, annual-3)',
      'Spring call',
    ]);
  });

  it('adds no history entry for the page that is already open', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    await userEvent.click(
      screen.getByRole('button', { name: 'Application form' }),
    );
    await userEvent.click(screen.getByRole('button', { name: /Autumn call/ }));
    await userEvent.click(
      screen.getByRole('menuitemradio', { name: 'Autumn call' }),
    );
    expect(window.history.pushState).not.toHaveBeenCalled();
    expect(callInUrl()).toBe('autumn');
  });

  it('never swaps a call the user cannot edit for another one', async () => {
    renderApp('reviewed');
    expect(
      await screen.findByText('You cannot edit the form of this call'),
    ).toBeTruthy();
    expect(callInUrl()).toBe('reviewed');
    expect(screen.getByRole('button', { name: /Choose a call/ })).toBeTruthy();
  });

  it('explains itself to a user without calls to edit', async () => {
    signIn([]);
    renderApp();
    expect(await screen.findByText('You have no calls to edit')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Choose a call/ })).toBeNull();
  });

  it('says so when the calls cannot be loaded', async () => {
    vi.mocked(proposalProtectedCallsList).mockRejectedValue(new Error('500'));
    renderApp();
    expect(await screen.findByText('Could not load your calls')).toBeTruthy();
  });

  it('shows on returning to the tab what changed in the portal', async () => {
    renderApp('reviewed');
    await screen.findByText('You cannot edit the form of this call');

    signIn(managerOf('reviewed'));
    returnToTab();
    expect(await screen.findByText('Form of Call I review')).toBeTruthy();
    expect(await screen.findByText('12')).toBeTruthy();

    vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    ).mockResolvedValue(page([{ uuid: 'form-1', questions_count: 15 }]));
    returnToTab();
    expect(await screen.findByText('15')).toBeTruthy();
  });

  it('keeps the loaded page when a refresh on returning to the tab fails', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    vi.mocked(proposalProtectedCallsList).mockRejectedValue(new Error('502'));
    returnToTab();
    await waitFor(() =>
      expect(proposalProtectedCallsList).toHaveBeenCalledTimes(2),
    );
    expect(screen.getByText('Form of Autumn call')).toBeTruthy();
    expect(screen.queryByText('Could not load your calls')).toBeNull();
  });

  it('shows the name of the form when the number of questions fails to load', async () => {
    const forms = vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    );
    forms.mockRejectedValueOnce(new Error('500'));
    renderApp();
    expect(await screen.findByText('Could not be loaded')).toBeTruthy();
    expect(screen.getByText('Form of Autumn call')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('12')).toBeTruthy();
  });

  it('leaves the number of questions open when the list omits the form', async () => {
    vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    ).mockResolvedValue(page([]));
    renderApp();
    expect(await screen.findByText('Form of Autumn call')).toBeTruthy();
    expect(await screen.findByText('—')).toBeTruthy();
  });
});
