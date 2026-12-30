import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callWorkflowStepNotificationRulesList,
  proposalProtectedCallsNotificationPreviewRetrieve,
  proposalProtectedCallsProposalRolesList,
  proposalProtectedCallsRetrieve,
  proposalProtectedCallsWorkflowStepsList,
  rolesList,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { StepMailDialog } from './StepMailDialog';

const RULE = {
  uuid: 'check-done',
  step: 'check',
  trigger: 'step_completed',
  recipient: 'applicant',
  days_before: null,
  is_enabled: true,
  notified_proposal_roles: [],
  proposal_role: null,
  proposal_role_name: null,
};

const mockRules = (...data: object[]) =>
  vi
    .mocked(callWorkflowStepNotificationRulesList)
    .mockResolvedValue({ data } as any);

// As the app caches: what was read lately is not read again by itself.
const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });

const mockPreview = (subject: string) =>
  vi
    .mocked(proposalProtectedCallsNotificationPreviewRetrieve)
    .mockResolvedValue({ data: { subject, html: '' } } as any);

const renderDialog = (
  canEdit: boolean,
  client = newClient(),
  page: 'preview' | 'rule' = 'rule',
) =>
  render(
    <QueryClientProvider client={client}>
      <Provider store={createTablesStore()}>
        <StepMailDialog
          resolve={{
            callUuid: 'autumn',
            stepKey: 'check',
            stepName: 'Administrative check',
            rule: 'check-done',
            page,
            canEdit,
          }}
        />
      </Provider>
    </QueryClientProvider>,
  );

describe('Step mail dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRules(RULE);
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: [{ uuid: 'step', key: 'check', name: 'Administrative check' }],
    } as any);
    mockPreview('Checked');
    vi.mocked(proposalProtectedCallsProposalRolesList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(rolesList).mockResolvedValue({ data: [] } as any);
    // Still loading: only the rounds of the preview wait for the call.
    vi.mocked(proposalProtectedCallsRetrieve).mockReturnValue(
      new Promise(() => undefined) as any,
    );
  });

  it('opens the rule to edit without waiting for the call', async () => {
    renderDialog(true);
    expect(await screen.findByTestId('mail-rule-form')).toBeTruthy();
    expect(screen.queryByTestId('step-notification-preview')).toBeNull();
  });

  it('only shows the mail when the call cannot be edited', async () => {
    renderDialog(false);
    expect(await screen.findByTestId('step-notification-preview')).toBeTruthy();
    expect(screen.queryByTestId('mail-rule-form')).toBeNull();
  });

  it('reads the rules again each time it opens', async () => {
    const client = newClient();
    mockRules({ ...RULE, uuid: 'before-the-template' });
    const { unmount } = renderDialog(true, client);
    expect(await screen.findByTestId('step-notifications-list')).toBeTruthy();
    unmount();

    mockRules(RULE);
    renderDialog(true, client);
    expect(await screen.findByTestId('mail-rule-form')).toBeTruthy();
  });

  it('shows the new wording on coming back from the portal', async () => {
    renderDialog(true, newClient(), 'preview');
    expect(await screen.findByText('Checked')).toBeTruthy();

    mockPreview('Reworded');
    act(() => {
      window.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByText('Reworded')).toBeTruthy();
  });

  it('reads the mail again each time it opens', async () => {
    const client = newClient();
    const { unmount } = renderDialog(true, client, 'preview');
    expect(await screen.findByText('Checked')).toBeTruthy();
    unmount();

    mockPreview('Reworded');
    renderDialog(true, client, 'preview');
    expect(await screen.findByText('Reworded')).toBeTruthy();
  });
});
