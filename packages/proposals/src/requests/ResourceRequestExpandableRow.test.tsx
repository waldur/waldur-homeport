import { DrawerProvider } from '@/drawer/DrawerContext';
import { createTablesStore } from '@/table/store';
import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourceChecklistRetrieve,
  proposalProposalsResourcesList,
} from 'waldur-js-client';

import { RequestPresentationProvider } from './requestPresentation';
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

describe('ResourceRequestExpandableRow comparison', () => {
  const headers = () =>
    screen.getAllByRole('columnheader').map((cell) => cell.textContent);

  it('sets the recommended and awarded amounts beside the requested', async () => {
    const row = request({
      requested_offering: { ...request().requested_offering, uuid: 'o1' },
      recommended_limits: { cpu_hours: 30000 },
    });
    renderWithProviders(
      <Provider store={createTablesStore()}>
        <DrawerProvider>
          <ResourceRequestExpandableRow
            row={row}
            award={{
              uuid: 'a1',
              requested: row,
              awarded: { ...row, limits: { cpu_hours: 25000 } },
              change: 'changed',
            }}
          />
        </DrawerProvider>
      </Provider>,
    );

    expect(
      await screen.findByRole('row', {
        name: 'CPU Core Hours 40,000 hours 30,000 hours 25,000 hours',
      }),
    ).toBeInTheDocument();
    expect(headers()).toEqual([
      'Component',
      'Requested',
      'Recommended',
      'Awarded',
    ]);
  });

  it('lists every component, past the size of a page', async () => {
    const components = Array.from({ length: 12 }, (_, index) => ({
      type: `c${index}`,
      name: `Component ${index}`,
      measured_unit: 'hours',
      billing_type: 'limit',
    }));
    renderWithProviders(
      <Provider store={createTablesStore()}>
        <DrawerProvider>
          <ResourceRequestExpandableRow
            row={request({
              recommended_limits: {},
              requested_offering: {
                ...request().requested_offering,
                components,
              },
            })}
          />
        </DrawerProvider>
      </Provider>,
    );

    expect(await screen.findByText('Component 11')).toBeInTheDocument();
  });

  it('shows no recommendation to a viewer who may not read it', () => {
    renderWithProviders(
      <ResourceRequestExpandableRow
        row={request({ recommended_limits: null })}
      />,
    );

    expect(screen.queryByText('Recommended')).not.toBeInTheDocument();
    expect(screen.getByText('Requested amounts')).toBeInTheDocument();
  });
});

describe('ResourceRequestExpandableRow recommendation for the offering', () => {
  const headers = () =>
    screen.getAllByRole('columnheader').map((cell) => cell.textContent);

  const own = (uuid: string, cpu: number) =>
    request({
      uuid,
      limits: { cpu_hours: cpu },
      requested_offering: { ...request().requested_offering, uuid: 'o1' },
      recommended_limits: { cpu_hours: 50000 },
    });

  const renderRow = (rows: any[]) => {
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue({
      data: rows,
    } as any);
    renderWithProviders(
      <Provider store={createTablesStore()}>
        <DrawerProvider>
          <ResourceRequestExpandableRow row={rows[0]} proposalUuid="p1" />
        </DrawerProvider>
      </Provider>,
    );
  };

  beforeEach(() => vi.clearAllMocks());

  it('sets it against the total of the offering requests', async () => {
    const other = request({
      uuid: 'request-3',
      limits: { cpu_hours: 999 },
      requested_offering: { ...request().requested_offering, uuid: 'o2' },
    });
    renderRow([own('request-1', 40000), own('request-2', 20000), other]);

    expect(
      await screen.findByRole('row', {
        name: 'CPU Core Hours 40,000 hours 60,000 hours 50,000 hours',
      }),
    ).toBeInTheDocument();
    expect(headers()).toEqual([
      'Component',
      'Requested',
      'Requested on this offering',
      'Recommended for this offering',
    ]);
  });

  it('adds no total for the only request of the offering', async () => {
    renderRow([own('request-1', 40000)]);

    expect(
      await screen.findByRole('row', {
        name: 'CPU Core Hours 40,000 hours 50,000 hours',
      }),
    ).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(proposalProposalsResourcesList).toHaveBeenCalled(),
    );
    expect(headers()).toEqual(['Component', 'Requested', 'Recommended']);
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

describe('ResourceRequestExpandableRow option values', () => {
  const renderOption = (option: any, value: unknown) =>
    renderWithProviders(
      <RequestPresentationProvider
        value={{
          currency: 'EUR',
          pricesConcealed: false,
          callVocabulary: true,
        }}
      >
        <ResourceRequestExpandableRow
          row={request({
            attributes: { answer: value },
            requested_offering: {
              ...request().requested_offering,
              components: [],
              options: {
                order: ['answer'],
                options: { answer: { label: 'Answer', ...option } },
              },
            },
          })}
        />
      </RequestPresentationProvider>,
    );
  // Provider, category, then the option.
  const shown = () => screen.getAllByRole('definition')[2];

  it.each([
    ['an amount of money', { type: 'money' }, 25, '€25.00'],
    ['a multiple choice', { type: 'select_string_multi' }, ['a', 'b'], 'a, b'],
    [
      'a multiple choice stored as one text',
      { type: 'select_string_multi' },
      'a',
      'a',
    ],
    ['a zero', { type: 'integer' }, 0, '0'],
    [
      'a choice stored with its name',
      { type: 'select_string' },
      { name: 'A' },
      'A',
    ],
    ['an unticked box', { type: 'boolean' }, false, 'No'],
    ['an option not answered', { type: 'string' }, undefined, '—'],
    ['an empty multiple choice', { type: 'select_string_multi' }, [], '—'],
  ])('shows %s', (_, option, value, text) => {
    renderOption(option, value);
    expect(shown()).toHaveTextContent(new RegExp(`^${text}$`));
  });

  it('shows a date in words', () => {
    renderOption({ type: 'date' }, '2026-12-30');
    expect(shown()).not.toHaveTextContent('2026-12-30');
    expect(shown()).toHaveTextContent('2026');
  });

  it('shows formatted text formatted, without what is unsafe', () => {
    renderOption(
      { type: 'html_text' },
      '<p>One <b>two</b></p><script>alert(1)</script>',
    );
    expect(shown()).toHaveTextContent(/^One two$/);
    expect(shown().innerHTML).toContain('One <b>two</b>');
    expect(shown().innerHTML).not.toContain('script');
  });
});
