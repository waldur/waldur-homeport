import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callProposalProjectRoleMappingsCount,
  proposalProtectedCallsActivate,
  proposalProtectedCallsWorkflowCheckRetrieve,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { CallActions } from './CallActions';

vi.mock('../workflow/queries', () => ({
  callWorkflowStepsKey: (uuid: string) => ['callWorkflowSteps', uuid],
  fetchCallWorkflowSteps: vi
    .fn()
    .mockResolvedValue([
      { is_enabled: true, is_mandatory: true, is_allocation_decision: true },
    ]),
}));

const call = {
  uuid: 'call-uuid',
  state: 'draft',
  manager_uuid: 'manager-uuid',
  rounds: [{ uuid: 'round-uuid' }],
  offerings: [{ uuid: 'offering-uuid' }],
} as any;

const mockMappingCount = (count: number) =>
  vi.mocked(callProposalProjectRoleMappingsCount).mockResolvedValue({
    response: new Response(null, {
      headers: { 'x-result-count': String(count) },
    }),
  } as any);

const activate = async () => {
  renderWithProviders(<CallActions call={call} refetch={vi.fn()} />);
  await userEvent.click(screen.getByRole('button'));
  // Enabled once the workflow steps have loaded.
  const item = await screen.findByRole('menuitem', { name: 'Activate' });
  await waitFor(() => expect(item).not.toHaveAttribute('data-disabled'));
  await userEvent.click(item);
  await waitFor(() => expect(useModal().confirm).toHaveBeenCalled());
  const body = vi.mocked(useModal().confirm).mock.calls[0][1] as ReactElement;
  render(<>{body}</>);
};

describe('CallActions activation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    vi.mocked(proposalProtectedCallsActivate).mockResolvedValue({} as any);
  });

  it('warns that allocated projects will be empty when the call has no role mappings', async () => {
    mockMappingCount(0);
    await activate();
    expect(screen.getByText('No role mappings')).toBeInTheDocument();
    expect(callProposalProjectRoleMappingsCount).toHaveBeenCalledWith({
      query: { call_uuid: 'call-uuid' },
    });
  });

  it('does not warn when the call has role mappings', async () => {
    mockMappingCount(2);
    await activate();
    expect(screen.queryByText('No role mappings')).not.toBeInTheDocument();
  });

  it('does not warn when the mappings cannot be counted', async () => {
    vi.mocked(callProposalProjectRoleMappingsCount).mockRejectedValue(
      new Error('network'),
    );
    await activate();
    expect(screen.queryByText('No role mappings')).not.toBeInTheDocument();
    expect(proposalProtectedCallsActivate).toHaveBeenCalled();
  });

  it('shows every error of the workflow check when activation is refused', async () => {
    mockMappingCount(1);
    vi.mocked(proposalProtectedCallsActivate).mockRejectedValue({
      detail: 'Call must have a round to be activated.',
      workflow_check: [
        {
          code: 'no_round',
          severity: 'error',
          step: null,
          step_name: null,
          field: 'rounds',
          message: 'Call must have a round to be activated.',
          because: [],
        },
      ],
    });
    await activate();
    await waitFor(() => expect(useModal().openDialog).toHaveBeenCalled());
    const [, options] = vi.mocked(useModal().openDialog).mock.calls[0];
    expect((options as any).resolve.findings).toHaveLength(1);
  });
});

describe('CallActions activate label', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
  });

  it.each([
    [1, 'Activate (1 error)'],
    [3, 'Activate (3 errors)'],
  ])('counts %i workflow check error(s)', async (error, label) => {
    vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
      data: { summary: { error, warning: 0, info: 0 }, findings: [] },
    } as any);
    renderWithProviders(<CallActions call={call} refetch={vi.fn()} />);
    await userEvent.click(screen.getByRole('button'));
    expect(await screen.findByRole('menuitem', { name: label })).toBeTruthy();
  });
});

describe('CallActions edit', () => {
  const open = async (stateName: string, user: object) => {
    vi.mocked(useUser).mockReturnValue(user as any);
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: stateName },
      params: {},
    } as any);
    renderWithProviders(<CallActions call={{ ...call, state: 'active' }} />);
    await userEvent.click(screen.getByRole('button'));
    await screen.findByRole('menuitem', { name: 'Duplicate call' });
    return screen.queryByRole('menuitem', { name: 'Edit call' });
  };

  it('is offered on the Manage page', async () => {
    expect(
      await open('protected-call.manage', { is_staff: true }),
    ).toBeInTheDocument();
  });

  it('is left out on the Edit page itself', async () => {
    expect(await open('protected-call.main', { is_staff: true })).toBeNull();
  });

  it('is left out for someone the Edit page refuses', async () => {
    expect(await open('protected-call.manage', { permissions: [] })).toBeNull();
  });
});
