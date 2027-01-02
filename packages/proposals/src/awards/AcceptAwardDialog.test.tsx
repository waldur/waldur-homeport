import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsCompleteWorkflowStep } from 'waldur-js-client';

import { AcceptAwardDialog, declinedItems } from './AcceptAwardDialog';

const item = (uuid: string, offering: string, optional: boolean) =>
  ({
    uuid,
    attributes: {},
    plan_name: null,
    requested_offering: {
      offering_name: offering,
      optional_to_accept: optional,
    },
  }) as any;

const resources = item('award-hpc', 'HPC', false);
const support = item('award-support', 'Support', true);
const training = item('award-training', 'Training', true);

const renderDialog = (awarded: any[]) =>
  renderWithProviders(
    <AcceptAwardDialog
      resolve={{
        proposal: { uuid: 'proposal-1', name: 'Proposal' } as any,
        stepUuid: 'step-1',
        awarded,
        callVocabulary: true,
        refetch: vi.fn(),
      }}
    />,
  );

describe('declinedItems', () => {
  it('names the optional items left unticked', () => {
    expect(
      declinedItems([support, training], {
        'award-support': true,
        'award-training': false,
      }),
    ).toEqual(['award-training']);
  });
});

describe('AcceptAwardDialog', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockReset();
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockResolvedValue({
      data: {},
    } as any);
  });

  it('lists only the items the applicant may decline, ticked', () => {
    renderDialog([resources, support]);

    expect(screen.getByRole('checkbox', { name: /Support/ })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /HPC/ })).toBeNull();
  });

  it('accepts the award and declines the items left unticked', async () => {
    renderDialog([resources, support, training]);

    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox', { name: /Training/ }));
    await user.click(screen.getByRole('button', { name: 'Accept award' }));

    expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalledWith({
      path: { uuid: 'proposal-1' },
      body: {
        step_uuid: 'step-1',
        outcome: 'accepted',
        declined_awarded_resources: ['award-training'],
      },
    });
  });

  it('refuses to accept nothing when every item is optional', async () => {
    renderDialog([support]);

    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox', { name: /Support/ }));
    await user.click(screen.getByRole('button', { name: 'Accept award' }));

    expect(await screen.findByTestId('accept-nothing')).toBeInTheDocument();
    expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
  });
});
