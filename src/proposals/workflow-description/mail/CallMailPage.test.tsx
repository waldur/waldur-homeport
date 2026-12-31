import { screen } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { CallMailPage } from './CallMailPage';

vi.mock('waldur-proposals/src/notifications/MailCustomisePane', () => ({
  MailCustomisePane: ({ defaultScope }) => (
    <div data-testid="editor">{defaultScope}</div>
  ),
}));
vi.mock('@/proposals/utils', async (original) => ({
  ...(await original<object>()),
  useCallBreadcrumbItems: () => [],
}));

const renderPage = (params: Record<string, string>) => {
  vi.mocked(useCurrentStateAndParams).mockReturnValue({
    state: {},
    params: { call_uuid: 'call-uuid', ...params },
  } as any);
  return renderWithProviders(<CallMailPage />);
};

describe('CallMailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    vi.mocked(sdk.proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { uuid: 'call-uuid', name: 'Autumn call', state: 'active' },
    } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewRetrieve,
    ).mockResolvedValue({
      data: { key: 'workflow_step_event:applicant', label: 'Step event' },
    } as any);
  });

  it("starts a step's mail on the step's own wording", async () => {
    renderPage({
      step: 'report',
      trigger: 'step_started',
      recipient: 'applicant',
    });
    expect(await screen.findByTestId('editor')).toHaveTextContent('step');
  });

  it("starts any other mail on the call's wording", async () => {
    renderPage({ mail_type: 'proposal_decided' });
    expect(await screen.findByTestId('editor')).toHaveTextContent('call');
  });
});
