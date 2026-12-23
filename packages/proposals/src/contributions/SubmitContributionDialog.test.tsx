import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourcesList,
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsSubmitContribution,
} from 'waldur-js-client';

import { SubmitContributionDialog } from './SubmitContributionDialog';

const component = (type: string, name: string, billing_type = 'limit') => ({
  type,
  name,
  measured_unit: 'hours',
  billing_type,
});

const request = (offering: string, limits: Record<string, number>) => ({
  uuid: `request-${offering}-${limits.cpu}`,
  limits,
  requested_offering: {
    uuid: offering,
    components: [
      component('cpu', 'CPU'),
      component('gpu', 'GPU'),
      component('support', 'Support', 'usage'),
    ],
  },
});

const renderDialog = (
  recommended_limits: Record<string, number> | null,
  recommendable_components: string[] | null = recommended_limits && ['cpu'],
  step: object = {},
) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <SubmitContributionDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: { contribution_outcomes: [], ...step } as any,
          contribution: {
            uuid: 'contribution-1',
            requested_offering_uuid: 'offering-1',
            recommended_limits,
            recommendable_components,
          } as any,
          title: 'HPC',
        }}
      />
    </QueryClientProvider>,
  );

const submittedBody = () =>
  vi.mocked(proposalProposalsSubmitContribution).mock.calls[0][0].body;

describe('SubmitContributionDialog recommended amounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsSubmitContribution).mockResolvedValue({} as any);
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue({
      data: [
        request('offering-1', { cpu: 100, support: 5 }),
        request('offering-1', { cpu: 50 }),
        request('offering-2', { gpu: 7 }),
      ],
    } as any);
  });

  it('takes an amount per requested component of the own offering', async () => {
    renderDialog({});

    const input = await screen.findByLabelText(/CPU/);
    expect(screen.getByText('Requested: 150 hours')).toBeInTheDocument();
    expect(screen.queryByLabelText(/GPU|Support/)).not.toBeInTheDocument();

    await userEvent.type(input, '120');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(submittedBody()?.recommended_limits).toEqual({ cpu: 120 }),
    );
  });

  // Requested and billed by limit, but not priced by the call's plan: the
  // backend would refuse an amount of it.
  it('offers only the components the backend accepts', async () => {
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue({
      data: [request('offering-1', { cpu: 100, gpu: 2 })],
    } as any);
    renderDialog({}, ['cpu']);

    expect(await screen.findByLabelText(/CPU/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/GPU/)).not.toBeInTheDocument();
  });

  it('sends no amount for a component left empty', async () => {
    renderDialog({});

    await screen.findByLabelText(/CPU/);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(submittedBody()?.recommended_limits).toEqual({}),
    );
  });

  it('starts from the amounts the contribution holds', async () => {
    renderDialog({ cpu: 90 });

    expect(await screen.findByLabelText(/CPU/)).toHaveValue(90);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(submittedBody()?.recommended_limits).toEqual({ cpu: 90 }),
    );
  });

  it('leaves the amounts alone when the requests fail to load', async () => {
    vi.mocked(proposalProposalsResourcesList).mockRejectedValue(new Error());
    renderDialog({ cpu: 90 });

    await screen.findByText('Unable to load the requested amounts.');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    expect(submittedBody()).not.toHaveProperty('recommended_limits');
  });

  it('asks for none on a step that does not collect them', async () => {
    renderDialog(null);

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    expect(submittedBody()).not.toHaveProperty('recommended_limits');
    expect(proposalProposalsResourcesList).not.toHaveBeenCalled();
  });
});

describe('SubmitContributionDialog with a form filled in from an earlier step', () => {
  it("warns that the contribution's form is not saved", async () => {
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
      data: {
        questions: [
          {
            uuid: 'score',
            question_type: 'number',
            prefill: { answer_data: 5, step_name: 'Report' },
            existing_answer: null,
          },
        ],
      },
    } as any);
    renderDialog(null, null, {
      call_step_uuid: 'step-1',
      checklist_status: { has_checklist: true },
    });
    expect(await screen.findByTestId('unsaved-prefill')).toBeInTheDocument();
    expect(proposalProposalsStepChecklistRetrieve).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ contribution_uuid: 'contribution-1' }),
      }),
    );
  });
});
