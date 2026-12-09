import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { setTableQueryRows } from '@/table/mockTableQuery';
import { renderWithProviders } from '@/test/harness';

import { ProposalExpandableRow } from './ProposalExpandableRow';

// Serves the rows setTableQueryRows sets; no request fires.
vi.mock(
  'waldur-table/src/useTableQuery',
  () => import('@/table/mockTableQuery'),
);

vi.mock('@/proposals/proposal/create-review/RateStars', () => ({
  RateStars: ({ value }) => <span>{`stars: ${value}`}</span>,
}));

vi.mock('@/proposals/manage/ProposalStepCell', () => ({
  useProposalStepOwner: () => null,
}));

vi.mock('./ProposalReviewsRowActions', () => ({
  ProposalReviewsRowActions: () => null,
}));

const reviews = [
  { uuid: 'r1', state: 'submitted', summary_score: 4, reviewer_full_name: 'A' },
  { uuid: 'r2', state: 'in_review', summary_score: 3, reviewer_full_name: 'B' },
  { uuid: 'r3', state: 'rejected', summary_score: 0, reviewer_full_name: 'C' },
];

const renderRow = (resultCount = 3) => {
  const store = configureStore()({
    tables: {
      'ProposalReviewsListproposal-uuid': {
        loading: false,
        pagination: { pageSize: 5, resultCount, currentPage: 1 },
        toggled: {},
        activeColumns: {},
        columnPositions: [],
      },
    },
    workspace: { user: {} },
  });
  renderWithProviders(
    <Provider store={store}>
      <ProposalExpandableRow
        row={
          {
            uuid: 'proposal-uuid',
            call_uuid: 'call-uuid',
            status_labels: [],
          } as any
        }
      />
    </Provider>,
  );
};

describe('ProposalExpandableRow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTableQueryRows(reviews);
    vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue(
      new Error('No checklist'),
    );
  });

  // A draft score, or the default 0 of a declined review, must not read as a
  // final rating to the call manager.
  it('shows star scores only for submitted reviews', async () => {
    renderRow();

    expect(await screen.findByText('stars: 4')).toBeInTheDocument();
    expect(screen.getAllByText(/^stars:/)).toHaveLength(1);
    expect(screen.queryByText('stars: 3')).not.toBeInTheDocument();
    expect(screen.queryByText('stars: 0')).not.toBeInTheDocument();
  });

  it('asks only for the compliance questions shown for the answers', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        questions: [
          { uuid: 't', description: 'Ethics', question_type: 'title' },
          {
            uuid: 'q',
            description: 'Is it commercial?',
            question_type: 'boolean',
            existing_answer: { answer_data: false },
          },
        ],
      },
    } as any);
    renderRow();

    expect(
      await screen.findByRole('tab', { name: /Application form.*1/ }),
    ).toBeInTheDocument();
    // Without include_all, which returns the hidden ones too.
    expect(proposalProposalsChecklistRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'proposal-uuid' },
    });
  });

  // A long application form laid out behind the open Reviews tab made an
  // empty Reviews tab as tall as every answer.
  it('renders the application form answers only once their tab is opened', async () => {
    setTableQueryRows([]);
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        questions: [
          {
            uuid: 'q1',
            description: 'Requested node hours',
            question_type: 'text_input',
            existing_answer: { answer_data: '50000' },
          },
        ],
      },
    } as any);
    renderRow(0);

    const formTab = await screen.findByRole('tab', {
      name: /Application form/,
    });
    expect(screen.queryByText('Requested node hours')).not.toBeInTheDocument();

    await userEvent.click(formTab);

    expect(await screen.findByText('Requested node hours')).toBeInTheDocument();
    expect(screen.getByText('50000')).toBeInTheDocument();
  });
});
