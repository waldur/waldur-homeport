import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Proposal } from 'waldur-js-client';

import { RequestPresentationProvider } from '../requests/requestPresentation';

import { ScienceFieldsRow } from './ProposalFactRows';
import { ProposalOverviewCard } from './ProposalOverviewCard';

const proposal = {
  call_name: 'Regular access',
  round: { name: 'Round 1', cutoff_time: null },
  created_by_name: 'Jane Roe',
  science_fields: [
    { domain_name: 'Physics', sub_domain_name: 'Optics', share: 100 },
  ],
} as unknown as Proposal;

describe('ProposalOverviewCard', () => {
  it("shows the page's link and rows with the shared facts", () => {
    renderWithProviders(
      <ProposalOverviewCard
        proposal={proposal}
        callName={<a href="/call/">Regular access</a>}
      >
        <ScienceFieldsRow proposal={proposal} labels={undefined} />
      </ProposalOverviewCard>,
    );
    expect(screen.getByRole('link', { name: 'Regular access' })).toBeVisible();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    expect(screen.getByText(/Physics/)).toBeInTheDocument();
  });

  it('names no call where the deployment hides calls', () => {
    renderWithProviders(
      <RequestPresentationProvider
        value={{ currency: '', pricesConcealed: false, callVocabulary: false }}
      >
        <ProposalOverviewCard proposal={proposal} />
      </RequestPresentationProvider>,
    );
    expect(screen.queryByText('Regular access')).not.toBeInTheDocument();
    expect(screen.queryByText('Round 1')).not.toBeInTheDocument();
    expect(screen.getByText('Jane Roe')).toBeInTheDocument();
  });
});
