import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import { ComplianceSummary } from './ComplianceSummary';
import { SectionOpenProvider } from './sectionOpen';

const renderSummary = (props = {}) =>
  renderWithProviders(
    <SectionOpenProvider value={{ isOpen: () => true, setOpen: vi.fn() }}>
      <ComplianceSummary proposal={{ uuid: 'proposal-1' } as any} {...props} />
    </SectionOpenProvider>,
  );

describe('ComplianceSummary', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockReset();
  });

  it.each([
    [true, 'Questions answered during proposal submission.'],
    [false, 'Questions answered when the request was submitted.'],
  ])('words the card for the deployment (%s)', async (callVocabulary, text) => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: { questions: [], checklist: { name: 'Form' } },
    } as any);
    renderSummary({ callVocabulary });
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('is left out, without an error, for whoever may not read it', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue({
      response: { status: 403 },
    });
    renderSummary();
    await waitFor(() =>
      expect(screen.queryByText('Application form')).not.toBeInTheDocument(),
    );
    expect(useNotify().showErrorResponse).not.toHaveBeenCalled();
  });
});
