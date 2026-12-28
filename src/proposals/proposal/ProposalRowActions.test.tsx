import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { getArchivedCallReason } from '../archivedCall';

import { ProposalRowActions } from './ProposalRowActions';

const assignment = vi.hoisted(() => ({
  value: { canManage: false, blocker: null as string | null },
}));
vi.mock('./create/utils', () => ({
  useReviewerAssignment: () => assignment.value,
  CreateManualAssignmentDialog: () => null,
}));
vi.mock('./ReviewProposalMyselfAction', () => ({
  ReviewProposalMyselfAction: () => null,
}));
vi.mock('./ChangeEvaluationTrackAction', () => ({
  ChangeEvaluationTrackAction: ({ archived }: { archived?: string }) => (
    <div data-testid="change-track">{archived}</div>
  ),
}));
vi.mock('./DownloadProposalPdfAction', () => ({
  DownloadProposalPdfAction: () => null,
}));

const row = {
  uuid: 'p1',
  name: 'Lattice QCD',
  call_uuid: 'call-1',
  call_managing_organisation_uuid: 'org-1',
};

const open = async (props: Record<string, unknown> = {}) => {
  renderWithProviders(
    <ProposalRowActions row={{ ...row, ...props }} refetch={vi.fn()} />,
  );
  await userEvent.setup().click(screen.getByRole('button'));
};

describe('ProposalRowActions', () => {
  it("offers the call's managers to message the applicants", async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'staff',
      is_staff: true,
      permissions: [],
    } as any);
    await open();
    expect(
      await screen.findByRole('menuitem', {
        name: /Message applicants or reviewers/,
      }),
    ).toBeInTheDocument();
  });

  it('offers to assign a reviewer to a proposal that can take one', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'manager',
      is_staff: false,
      permissions: [],
    } as any);
    assignment.value = { canManage: true, blocker: null };
    await open();
    const item = await screen.findByRole('menuitem', {
      name: /Assign reviewer/,
    });
    expect(item).not.toHaveAttribute('aria-disabled', 'true');
  });

  it("says a proposal of an archived call takes no reviewer, from the row's call_state", async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'manager',
      is_staff: false,
      permissions: [],
    } as any);
    assignment.value = { canManage: true, blocker: null };
    await open({ call_state: 'archived' });
    const item = await screen.findByRole('menuitem', {
      name: /Assign reviewer/,
    });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(getArchivedCallReason())).toBeInTheDocument();
  });

  it('says why a proposal cannot take a reviewer now', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'manager',
      is_staff: false,
      permissions: [],
    } as any);
    assignment.value = {
      canManage: true,
      blocker: 'The proposal is not submitted yet.',
    };
    await open();
    const item = await screen.findByRole('menuitem', {
      name: /Assign reviewer/,
    });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText('The proposal is not submitted yet.'),
    ).toBeInTheDocument();
  });

  it('offers no assignment to someone who does not manage reviews', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'applicant',
      is_staff: false,
      permissions: [],
    } as any);
    assignment.value = { canManage: false, blocker: null };
    await open();
    expect(
      screen.queryByRole('menuitem', { name: /Assign reviewer/ }),
    ).not.toBeInTheDocument();
  });

  it('keeps it from someone who cannot manage the call', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'applicant',
      is_staff: false,
      permissions: [],
    } as any);
    await open();
    expect(
      screen.queryByRole('menuitem', {
        name: /Message applicants or reviewers/,
      }),
    ).not.toBeInTheDocument();
  });

  describe('changing the evaluation track', () => {
    const as = (is_staff: boolean) =>
      vi.mocked(useUser).mockReturnValue({
        uuid: 'someone',
        is_staff,
        permissions: [],
      } as any);

    it('is offered on a proposal with a track', async () => {
      as(true);
      await open({ evaluation_track: 'standard' });
      expect(await screen.findByTestId('change-track')).toBeEmptyDOMElement();
    });

    it('is told that the call is archived', async () => {
      as(true);
      await open({ evaluation_track: 'standard', call_state: 'archived' });
      expect(await screen.findByTestId('change-track')).toHaveTextContent(
        getArchivedCallReason(),
      );
    });

    it('is not offered on a proposal without a track', async () => {
      as(true);
      await open({ evaluation_track: null });
      await screen.findByRole('menuitem', {
        name: /Message applicants or reviewers/,
      });
      expect(screen.queryByTestId('change-track')).not.toBeInTheDocument();
    });

    it('is not offered to someone who does not manage the call', async () => {
      as(false);
      await open({ evaluation_track: 'standard' });
      expect(screen.queryByTestId('change-track')).not.toBeInTheDocument();
    });
  });
});
