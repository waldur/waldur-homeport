import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsResourceChecklistRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ResourceRequestExpandableRow } from './ResourceRequestExpandableRow';

const request = (overrides = {}) =>
  ({
    uuid: 'request-1',
    limits: { cpu_hours: 40000 },
    attributes: { partition: 'general', backup: true },
    requested_offering: {
      provider_name: 'National Research Council',
      category_name: 'HPC Compute',
      components: [
        {
          type: 'cpu_hours',
          name: 'CPU Core Hours',
          measured_unit: 'hours',
          billing_type: 'limit',
        },
        {
          type: 'support',
          name: 'Priority support',
          measured_unit: 'hours',
          billing_type: 'limit',
        },
      ],
      options: {
        order: ['backup'],
        options: { backup: { label: 'Daily backup', type: 'boolean' } },
      },
    },
    ...overrides,
  }) as any;

describe('ResourceRequestExpandableRow', () => {
  it('lists where it runs, each amount and the option answers', () => {
    renderWithProviders(<ResourceRequestExpandableRow row={request()} />);

    expect(screen.getByText('National Research Council')).toBeInTheDocument();
    expect(screen.getByText('general')).toBeInTheDocument();
    expect(screen.getByText('Requested amounts')).toBeInTheDocument();
    expect(screen.getByText('40,000 hours')).toBeInTheDocument();
    expect(screen.getByText('Daily backup:')).toBeInTheDocument();
  });

  it('says a component nothing was asked for is not requested', () => {
    renderWithProviders(<ResourceRequestExpandableRow row={request()} />);

    expect(screen.getByText('Not requested')).toBeInTheDocument();
  });

  it('leaves out the amounts heading when the offering has none to ask for', () => {
    renderWithProviders(
      <ResourceRequestExpandableRow
        row={request({
          requested_offering: {
            ...request().requested_offering,
            components: [],
          },
        })}
      />,
    );

    expect(screen.queryByText('Requested amounts')).not.toBeInTheDocument();
  });
});

describe('ResourceRequestExpandableRow request questions', () => {
  beforeEach(() => vi.clearAllMocks());

  const asking = () =>
    request({
      requested_offering: {
        ...request().requested_offering,
        request_checklist: 'form-1',
      },
    });

  it('lists the answers to the questions its offering asks', async () => {
    vi.mocked(proposalProposalsResourceChecklistRetrieve).mockResolvedValue({
      data: {
        checklist: { uuid: 'form-1', name: 'Partition details' },
        questions: [
          {
            uuid: 'q1',
            description: 'Expected number of jobs',
            question_type: 'number',
            required: true,
            order: 1,
            existing_answer: { answer_data: 120 },
          },
        ],
      },
    } as any);

    renderWithProviders(
      <ResourceRequestExpandableRow row={asking()} proposalUuid="p1" />,
    );

    expect(await screen.findByText('Request details')).toBeInTheDocument();
    expect(screen.getByText('Expected number of jobs')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(proposalProposalsResourceChecklistRetrieve).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { uuid: 'p1', obj_uuid: 'request-1' },
      }),
    );
  });

  it('reads no answers for an offering that asks nothing', () => {
    renderWithProviders(
      <ResourceRequestExpandableRow row={request()} proposalUuid="p1" />,
    );

    expect(screen.queryByText('Request details')).not.toBeInTheDocument();
    expect(proposalProposalsResourceChecklistRetrieve).not.toHaveBeenCalled();
  });
});
