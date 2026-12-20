import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsRevokeRoleAssignment,
  proposalProposalsRoleAssignmentsSet,
} from 'waldur-js-client';

import { executePickPlan } from './panelQueries';

const earlier = {
  uuid: 'as-1',
  user_uuid: 'e1',
  user_full_name: 'Ada Lovelace',
  is_lead: true,
  approval_state: 'proposed' as const,
};

describe('executePickPlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsRevokeRoleAssignment).mockResolvedValue({
      data: {},
    } as any);
  });

  it('withdraws the earlier pick, then assigns the new one', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsSet).mockResolvedValue({
      data: {},
    } as any);
    await executePickPlan({
      proposalUuid: 'p1',
      roleUuid: 'rap',
      candidateUuid: 'e2',
      plan: { revoke: earlier, assign: { isLead: true } },
    });
    expect(proposalProposalsRevokeRoleAssignment).toHaveBeenCalledWith({
      path: { uuid: 'p1' },
      body: { assignment_uuid: 'as-1' },
    });
    expect(proposalProposalsRoleAssignmentsSet).toHaveBeenCalledWith({
      path: { uuid: 'p1' },
      body: { role_uuid: 'rap', user_uuid: 'e2', is_lead: true },
    });
  });

  it('says the earlier pick was withdrawn when the new one is refused', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsSet).mockRejectedValue(
      new Error('A conflict of interest is recorded.'),
    );
    await expect(
      executePickPlan({
        proposalUuid: 'p1',
        roleUuid: 'rap',
        candidateUuid: 'e2',
        plan: { revoke: earlier, assign: { isLead: true } },
      }),
    ).rejects.toThrow(
      'Your earlier pick of Ada Lovelace was withdrawn, but the new pick was refused: A conflict of interest is recorded.',
    );
  });

  it('passes a refusal through unchanged when nothing was withdrawn', async () => {
    const refusal = new Error('Refused.');
    vi.mocked(proposalProposalsRoleAssignmentsSet).mockRejectedValue(refusal);
    await expect(
      executePickPlan({
        proposalUuid: 'p1',
        roleUuid: 'rap',
        candidateUuid: 'e2',
        plan: { assign: { isLead: false } },
      }),
    ).rejects.toBe(refusal);
    expect(proposalProposalsRevokeRoleAssignment).not.toHaveBeenCalled();
  });
});
