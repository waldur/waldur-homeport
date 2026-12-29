import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourcesPartialUpdate,
  proposalProposalsResourcesSet,
  proposalProposalsResourceSubmitAnswers,
} from 'waldur-js-client';

import { saveResourceRequest } from './saveResourceRequest';

const payload = {
  requested_offering_uuid: 'ro-1',
  attributes: {},
  limits: { cpu: 10 },
  purchase_order_reference: '',
};
const answers = [{ question_uuid: 'q1', answer_data: 'gpu' }];
const created = { uuid: 'new-1', requested_offering: { uuid: 'ro-1' } };

describe('saveResourceRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsResourcesSet).mockResolvedValue({
      data: created,
    } as any);
    vi.mocked(proposalProposalsResourcesPartialUpdate).mockResolvedValue({
      data: created,
    } as any);
  });

  it('creates the request, then sends its answers to it', async () => {
    vi.mocked(proposalProposalsResourceSubmitAnswers).mockResolvedValue(
      {} as any,
    );

    const result = await saveResourceRequest({
      proposalUuid: 'p1',
      payload,
      answers,
    });

    expect(result).toEqual({ status: 'saved', request: created });
    expect(proposalProposalsResourcesSet).toHaveBeenCalledWith({
      path: { uuid: 'p1' },
      body: payload,
    });
    expect(proposalProposalsResourceSubmitAnswers).toHaveBeenCalledWith({
      path: { uuid: 'p1', obj_uuid: 'new-1' },
      body: answers,
    });
  });

  it('returns the created request when its answers are refused', async () => {
    const refusal = { data: { 0: ['Not a valid answer.'] } };
    vi.mocked(proposalProposalsResourceSubmitAnswers).mockRejectedValue(
      refusal,
    );

    const result = await saveResourceRequest({
      proposalUuid: 'p1',
      payload,
      answers,
    });

    expect(result).toEqual({
      status: 'answers-refused',
      request: created,
      error: refusal,
    });
  });

  it('updates a saved request instead of creating another', async () => {
    vi.mocked(proposalProposalsResourceSubmitAnswers).mockResolvedValue(
      {} as any,
    );

    await saveResourceRequest({
      proposalUuid: 'p1',
      requestUuid: 'new-1',
      payload,
      answers,
    });

    expect(proposalProposalsResourcesSet).not.toHaveBeenCalled();
    expect(proposalProposalsResourcesPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'p1', obj_uuid: 'new-1' },
      body: payload,
    });
  });

  it('sends nothing more for an offering that asks nothing', async () => {
    await saveResourceRequest({ proposalUuid: 'p1', payload, answers: [] });

    expect(proposalProposalsResourceSubmitAnswers).not.toHaveBeenCalled();
  });

  it('lets a refused request fail as it is', async () => {
    vi.mocked(proposalProposalsResourcesSet).mockRejectedValue(
      new Error('refused'),
    );

    await expect(
      saveResourceRequest({ proposalUuid: 'p1', payload, answers }),
    ).rejects.toThrow('refused');
    expect(proposalProposalsResourceSubmitAnswers).not.toHaveBeenCalled();
  });
});
