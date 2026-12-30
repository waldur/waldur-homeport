import { queryClient } from '@/core/queryClient';
import { router } from '@/router';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourceChecklistRetrieve,
  proposalProposalsResourceCompletionStatusRetrieve,
} from 'waldur-js-client';

import { invalidateRequestAnswers } from './requestAnswers';
import { RequestAnswers, UnansweredQuestionsHint } from './RequestAnswersBlock';

const NOT_FOUND = {
  detail: 'No RequestedResource matches the given query.',
  status: 404,
  response: { status: 404 },
};

// With the portal's own query client: its handler opens the error page when a
// query is not found.
describe('the answers of a request removed meanwhile', () => {
  afterEach(() => {
    queryClient.clear();
    vi.clearAllMocks();
  });

  it('leaves the page alone when the check for unanswered questions is not found', async () => {
    vi.mocked(proposalProposalsResourceCompletionStatusRetrieve)
      .mockResolvedValueOnce({ data: { is_completed: false } } as any)
      .mockRejectedValue(NOT_FOUND);
    render(
      <QueryClientProvider client={queryClient}>
        <UnansweredQuestionsHint proposalUuid="p1" requestUuid="r1" />
      </QueryClientProvider>,
    );
    await screen.findByTestId('unanswered-request-questions');

    await invalidateRequestAnswers(queryClient, 'p1');

    expect(
      proposalProposalsResourceCompletionStatusRetrieve,
    ).toHaveBeenCalledTimes(2);
    expect(router.stateService.go).not.toHaveBeenCalled();
  });

  it('leaves the page alone when its answers are not found', async () => {
    vi.mocked(proposalProposalsResourceChecklistRetrieve).mockRejectedValue(
      NOT_FOUND,
    );
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <RequestAnswers proposalUuid="p1" requestUuid="r1" />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(router.stateService.go).not.toHaveBeenCalled();
  });
});
