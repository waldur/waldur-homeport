import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourceCompletionStatusRetrieve,
  proposalPublicCallsOfferingRequestChecklistRetrieve,
} from 'waldur-js-client';

import { renderHookWithProviders } from '@/test/harness';

import {
  areRequestAnswersComplete,
  asksRequestQuestions,
  fetchOfferingRequestForm,
  missingRequestAnswers,
  requestAnswersToSend,
  useRequestAnswersCompletion,
} from './requestAnswers';

const asking = (uuid: string) => ({
  uuid,
  requested_offering: { request_checklist: 'form-1' },
});
const silent = (uuid: string) => ({
  uuid,
  requested_offering: { request_checklist: null },
});

describe('asksRequestQuestions', () => {
  it('is true only for an offering with a request checklist', () => {
    expect(asksRequestQuestions(asking('r1'))).toBe(true);
    expect(asksRequestQuestions(silent('r1'))).toBe(false);
    expect(asksRequestQuestions({ uuid: 'r1' })).toBe(false);
    expect(asksRequestQuestions(undefined)).toBe(false);
  });
});

describe('areRequestAnswersComplete', () => {
  it('asks nothing of requests whose offering has no questions', () => {
    expect(areRequestAnswersComplete([silent('r1')], {})).toBe(true);
    expect(areRequestAnswersComplete([], {})).toBe(true);
  });

  it('needs every asking request answered', () => {
    const rows = [asking('r1'), asking('r2'), silent('r3')];
    expect(areRequestAnswersComplete(rows, { r1: true, r2: true })).toBe(true);
    expect(areRequestAnswersComplete(rows, { r1: true, r2: false })).toBe(
      false,
    );
  });

  it('counts a request whose status is not read yet as unanswered', () => {
    expect(areRequestAnswersComplete([asking('r1')], {})).toBe(false);
  });
});

describe('useRequestAnswersCompletion', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the status of the asking requests only', async () => {
    vi.mocked(
      proposalProposalsResourceCompletionStatusRetrieve,
    ).mockImplementation(
      ({ path }) =>
        Promise.resolve({
          data: { is_completed: path.obj_uuid === 'r1' },
        }) as any,
    );
    const rows = [asking('r1'), asking('r2'), silent('r3')];
    const { result } = renderHookWithProviders(() =>
      useRequestAnswersCompletion('p1', rows),
    );

    await waitFor(() =>
      expect(result.current).toEqual({ r1: true, r2: false }),
    );
    expect(
      proposalProposalsResourceCompletionStatusRetrieve,
    ).toHaveBeenCalledTimes(2);
  });

  it('takes a request whose form was taken away as answered', async () => {
    vi.mocked(
      proposalProposalsResourceCompletionStatusRetrieve,
    ).mockRejectedValue({
      data: { detail: 'No checklist configured for this object' },
    });
    const rows = [asking('r1')];
    const { result } = renderHookWithProviders(() =>
      useRequestAnswersCompletion('p1', rows),
    );

    await waitFor(() => expect(result.current).toEqual({ r1: true }));
  });
});

describe('requestAnswersToSend', () => {
  const questions = [
    { uuid: 'q1', question_type: 'text_input' },
    { uuid: 'q2', question_type: 'single_select' },
    { uuid: 'q3', question_type: 'number' },
  ];

  it('sends the answers of the form the offering asks, a select as a list', () => {
    expect(
      requestAnswersToSend(
        {
          offering: { uuid: 'ro-1' },
          compliance_q1: 'gpu',
          compliance_q2: 'option-1',
          compliance_q3: '',
          // Left from another offering's form chosen before.
          compliance_other: 'x',
        },
        questions,
      ),
    ).toEqual([
      { question_uuid: 'q1', answer_data: 'gpu' },
      { question_uuid: 'q2', answer_data: ['option-1'] },
    ]);
  });

  it('removes a saved answer the form now leaves blank', () => {
    expect(
      requestAnswersToSend(
        { compliance_q1: 'gpu', compliance_q3: null },
        questions,
        { compliance_q1: 'cpu', compliance_q3: 12 },
      ),
    ).toEqual([
      { question_uuid: 'q1', answer_data: 'gpu' },
      { question_uuid: 'q3', answer_data: null },
    ]);
  });
});

describe('missingRequestAnswers', () => {
  it('names the required questions shown and left unanswered', () => {
    const questions = [
      { uuid: 'q1', question_type: 'text_input', required: true, order: 1 },
      { uuid: 'q2', question_type: 'text_input', required: false, order: 2 },
    ] as any[];
    expect(missingRequestAnswers(questions, {}).map((q) => q.uuid)).toEqual([
      'q1',
    ]);
    expect(missingRequestAnswers(questions, { compliance_q1: 'x' })).toEqual(
      [],
    );
  });
});

describe('fetchOfferingRequestForm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads every question of the offering form', async () => {
    vi.mocked(
      proposalPublicCallsOfferingRequestChecklistRetrieve,
    ).mockResolvedValue({ data: { questions: [{ uuid: 'q1' }] } } as any);

    await expect(fetchOfferingRequestForm('call-1', 'ro-1')).resolves.toEqual({
      questions: [{ uuid: 'q1' }],
    });
    expect(
      proposalPublicCallsOfferingRequestChecklistRetrieve,
    ).toHaveBeenCalledWith({
      path: { uuid: 'call-1', obj_uuid: 'ro-1' },
      query: { include_all: true },
    });
  });

  it('is null for an offering that asks nothing', async () => {
    vi.mocked(
      proposalPublicCallsOfferingRequestChecklistRetrieve,
    ).mockRejectedValue({
      data: { detail: 'No checklist configured for this object' },
    });

    await expect(
      fetchOfferingRequestForm('call-1', 'ro-1'),
    ).resolves.toBeNull();
  });
});
