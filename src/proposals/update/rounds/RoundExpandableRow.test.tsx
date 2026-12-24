import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { RoundExpandableRow } from './RoundExpandableRow';

// Tables of their own, tested on their own.
vi.mock('@/proposals/round/sent-emails/RoundSentEmailsTable', () => ({
  RoundSentEmailsTable: () => <div data-testid="sent-emails" />,
}));
vi.mock('@/proposals/round/ranking/RoundRankingTable', () => ({
  RoundRankingTable: () => null,
}));
vi.mock('@/proposals/round/steps/RoundStepsPanel', () => ({
  RoundStepsPanel: () => <div data-testid="round-steps" />,
}));
vi.mock('@/proposals/round/meeting-notes/RoundMeetingNotesPanel', () => ({
  RoundMeetingNotesPanel: () => null,
}));

const round = {
  uuid: 'round-uuid',
  name: 'Round 1',
  start_time: '2026-01-01T00:00:00Z',
  cutoff_time: '2026-02-01T00:00:00Z',
  status: 'ended',
  lifecycle_state: 'deciding',
  adopted_at: '2026-02-10T00:00:00Z',
  adoption_note: null,
  adoption_document: null,
  results_forced_reason: null,
  held_decisions_count: null,
} as any;

const call = {
  undecided_at_round_completion: 'refuse',
  publish_results: 'with_round',
} as any;

const renderRow = (roundProps = {}, callProps = {}) =>
  renderWithProviders(
    <RoundExpandableRow
      row={{ ...round, ...roundProps }}
      call={{ ...call, ...callProps }}
    />,
  );

describe('RoundExpandableRow adoption section', () => {
  it('leaves the section out while the record is withheld from the viewer', () => {
    renderRow();
    expect(screen.queryByTestId('round-adoption')).not.toBeInTheDocument();
    expect(screen.queryByText('Not recorded')).not.toBeInTheDocument();
  });

  it('shows the record to a viewer who may see held decisions', () => {
    renderRow({ held_decisions_count: 0, adoption_note: 'Board minutes' });
    expect(screen.getByTestId('round-adoption')).toHaveTextContent(
      'Board minutes',
    );
  });

  it('shows the record to everyone once the results are published', () => {
    renderRow({ lifecycle_state: 'results_published', adopted_at: null });
    expect(screen.getByTestId('round-adoption')).toHaveTextContent(
      'Not recorded',
    );
  });
});

describe('RoundExpandableRow sent emails', () => {
  const renderTabs = (canReadMail: boolean, committee?: object) =>
    renderWithProviders(
      <RoundExpandableRow
        row={round}
        call={call}
        committee={committee as any}
        canReadMail={canReadMail}
      />,
    );

  it("is a tab for the call's managers, read once it is opened", async () => {
    const user = userEvent.setup();
    renderTabs(true, { canEdit: true });
    expect(screen.queryByTestId('sent-emails')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Sent emails' }));
    expect(screen.getByTestId('sent-emails')).toBeInTheDocument();
    // Leaving and returning reads it again.
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    expect(screen.queryByTestId('sent-emails')).not.toBeInTheDocument();
  });

  it('is not offered to the panel, who may not read it', () => {
    renderTabs(false, { canEdit: false });
    expect(screen.getByRole('tab', { name: 'Ranking' })).toBeVisible();
    expect(
      screen.queryByRole('tab', { name: 'Sent emails' }),
    ).not.toBeInTheDocument();
  });

  it("stays for a manager kept from the committee's record", () => {
    renderTabs(true);
    expect(screen.getByRole('tab', { name: 'Sent emails' })).toBeVisible();
    expect(
      screen.queryByRole('tab', { name: 'Ranking' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Meeting notes' }),
    ).not.toBeInTheDocument();
  });
});

describe('RoundExpandableRow opened by a link', () => {
  it('opens on the tab the link names', () => {
    renderWithProviders(
      <RoundExpandableRow
        row={round}
        call={call}
        committee={{ canEdit: true, callUuid: 'call-uuid' }}
        initialTab="steps"
      />,
    );
    expect(screen.getByRole('tab', { name: 'Steps' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('round-steps')).toBeInTheDocument();
  });

  it('opens on the details for whoever cannot see the Steps tab', () => {
    renderWithProviders(
      <RoundExpandableRow
        row={round}
        call={call}
        canReadMail
        initialTab="steps"
      />,
    );
    expect(
      screen.queryByRole('tab', { name: 'Steps' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('opens on the details without one', () => {
    renderWithProviders(
      <RoundExpandableRow
        row={round}
        call={call}
        committee={{ canEdit: true, callUuid: 'call-uuid' }}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
