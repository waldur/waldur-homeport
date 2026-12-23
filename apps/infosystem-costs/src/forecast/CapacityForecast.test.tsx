import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemsCapacityRetrieve,
  infosystemsRetrieve,
  infosystemTemplatesCapacityQuote,
  marketplaceCategoriesList,
} from 'waldur-js-client';

import { renderWithProviders } from '../test/render';

import { CapacityForecast } from './CapacityForecast';

vi.mock('../router', () => ({
  useRoute: () => ({
    page: 'forecast',
    params: new URLSearchParams('infosystem=is-1'),
  }),
}));

// The charts draw on a canvas jsdom does not have; their titles are enough.
vi.mock('waldur-charts', () => ({
  ChartSpecView: ({ spec }) => <div data-testid="chart">{spec.title}</div>,
}));

const notify = vi.hoisted(() => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('waldur-notifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-notifications')>()),
  useNotify: () => notify,
}));

vi.mock('waldur-shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-shell')>()),
  useShellTheme: () => ({ theme: 'light' }),
}));

const CATEGORY = {
  uuid: 'cat-vm',
  title: 'Virtual machines',
  default_vm_category: true,
  components: [
    { type: 'vcpu', name: 'vCPU', measured_unit: 'cores' },
    { type: 'ram', name: 'RAM', measured_unit: 'GB' },
  ],
};

/** Prices each sizing at 10 a vCPU and 2 a GB of RAM, a month. */
const price = ({ body }) => ({
  data: {
    category_uuid: 'cat-vm',
    category_title: 'Virtual machines',
    components: CATEGORY.components,
    offerings: [
      {
        offering_uuid: 'off-a',
        offering_name: 'Tallinn VPC',
        provider_name: 'Cloud provider',
        complete: true,
        rows: body.sizings.map(({ key, sizing }) => ({
          key,
          plan_uuid: 'plan',
          plan_name: 'Standard',
          limits: sizing,
          monthly: ((sizing.vcpu || 0) * 10 + (sizing.ram || 0) * 2).toFixed(2),
          fits: true,
          problem: '',
          usage_components: [],
        })),
      },
    ],
  },
});

/** An infosystem whose one environment runs on nothing in the category yet. */
const startEmpty = () =>
  vi.mocked(infosystemsCapacityRetrieve).mockResolvedValue({
    data: {
      environments: [
        {
          uuid: 'e-prod',
          name: 'Production',
          kind: 'production',
          amounts: {},
          resources_count: 0,
        },
      ],
    },
  } as any);

describe('CapacityForecast', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(marketplaceCategoriesList).mockResolvedValue({
      data: [CATEGORY, { uuid: 'cat-x', title: 'Support', components: [] }],
    } as any);
    vi.mocked(infosystemsRetrieve).mockResolvedValue({
      data: {
        uuid: 'is-1',
        name: 'Tax system',
        customer: 'org-1',
        customer_name: 'Tax office',
      },
    } as any);
    // Production runs on 2 vCPU today; Test has nothing bound yet.
    vi.mocked(infosystemsCapacityRetrieve).mockResolvedValue({
      data: {
        environments: [
          {
            uuid: 'e-prod',
            name: 'Production',
            kind: 'production',
            amounts: { vcpu: 2, ram: 3.5 },
            resources_count: 1,
          },
          {
            uuid: 'e-test',
            name: 'Test',
            kind: 'test',
            amounts: {},
            resources_count: 0,
          },
        ],
      },
    } as any);
    vi.mocked(infosystemTemplatesCapacityQuote).mockImplementation(
      (options) => Promise.resolve(price(options as any)) as any,
    );
  });

  it("starts from the infosystem's environments as they run today", async () => {
    renderWithProviders(<CapacityForecast />);
    expect(await screen.findByLabelText('vCPU in Production')).toHaveValue(2);
    // Rounded up to whole units, as the forecast orders them.
    expect(screen.getByLabelText('RAM in Production')).toHaveValue(4);
    expect(screen.getByLabelText('vCPU in Test')).toHaveValue(0);
    expect(infosystemsCapacityRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
      query: { category: 'cat-vm' },
    });
    await waitFor(() =>
      expect(infosystemTemplatesCapacityQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            customer: 'org-1',
            category: 'cat-vm',
          }),
        }),
      ),
    );
  });

  it('prices environments added to the forecast, year by year', async () => {
    startEmpty();
    const user = userEvent.setup();
    renderWithProviders(<CapacityForecast />);
    const vcpu = await screen.findByLabelText('vCPU in Production');
    expect(
      screen.getByText('Enter the capacity an environment needs to price it.'),
    ).toBeInTheDocument();
    await user.clear(vcpu);
    await user.type(vcpu, '4');
    await user.click(screen.getByRole('button', { name: 'Add environment' }));
    expect(screen.getAllByTestId('forecast-environment')).toHaveLength(2);
    const ram = screen.getByLabelText('RAM in Environment 2');
    await user.clear(ram);
    await user.type(ram, '10');

    await waitFor(() =>
      expect(infosystemTemplatesCapacityQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            customer: 'org-1',
            category: 'cat-vm',
            sizings: expect.arrayContaining([
              {
                key: expect.stringMatching(/:1$/),
                sizing: { vcpu: 4, ram: 0 },
              },
              {
                key: expect.stringMatching(/:5$/),
                sizing: { vcpu: 0, ram: 10 },
              },
            ]),
          }),
        }),
      ),
    );
    // Five years by default: 4 vCPU (€40) and 10 GB RAM (€20) a month.
    expect((await screen.findAllByText('€720.00')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('€3,600.00').length).toBeGreaterThan(0);
    expect(
      screen.getByText('Cost per year', { selector: '[data-testid=chart]' }),
    ).toBeInTheDocument();
  });

  it('grows an environment each year', async () => {
    startEmpty();
    const user = userEvent.setup();
    renderWithProviders(<CapacityForecast />);
    const vcpu = await screen.findByLabelText('vCPU in Production');
    await user.clear(vcpu);
    await user.type(vcpu, '10');
    const growth = screen.getByLabelText('Yearly growth of Production');
    await user.clear(growth);
    await user.type(growth, '10');
    await waitFor(() =>
      expect(infosystemTemplatesCapacityQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            sizings: expect.arrayContaining([
              {
                key: expect.stringMatching(/:3$/),
                sizing: { vcpu: 13, ram: 0 },
              },
            ]),
          }),
        }),
      ),
    );
  });

  it('grows a component at a rate of its own once asked to', async () => {
    startEmpty();
    const user = userEvent.setup();
    renderWithProviders(<CapacityForecast />);
    const vcpu = await screen.findByLabelText('vCPU in Production');
    await user.clear(vcpu);
    await user.type(vcpu, '10');
    expect(
      screen.queryByLabelText('Yearly growth of vCPU in Production'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Growth per component'));
    const growth = screen.getByLabelText('Yearly growth of vCPU in Production');
    await user.clear(growth);
    await user.type(growth, '50');
    await waitFor(() =>
      expect(infosystemTemplatesCapacityQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            sizings: expect.arrayContaining([
              {
                key: expect.stringMatching(/:2$/),
                sizing: { vcpu: 15, ram: 0 },
              },
            ]),
          }),
        }),
      ),
    );
  });

  it('compares the offerings and shows the one chosen', async () => {
    vi.mocked(infosystemTemplatesCapacityQuote).mockImplementation(
      (options) => {
        const priced = price(options as any);
        const dearer = {
          ...priced.data.offerings[0],
          offering_uuid: 'off-b',
          offering_name: 'Helsinki VPC',
          rows: priced.data.offerings[0].rows.map((row) => ({
            ...row,
            monthly: (Number(row.monthly) * 2).toFixed(2),
          })),
        };
        return Promise.resolve({
          data: {
            ...priced.data,
            offerings: [...priced.data.offerings, dearer],
          },
        }) as any;
      },
    );
    const user = userEvent.setup();
    renderWithProviders(<CapacityForecast />);
    await screen.findByLabelText('Tallinn VPC');
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByLabelText('Tallinn VPC')).toBeChecked();
    await user.click(screen.getByLabelText('Helsinki VPC'));
    expect(screen.getByLabelText('Helsinki VPC')).toBeChecked();
  });

  it("checks the first year at the organization's prices", async () => {
    const user = userEvent.setup();
    renderWithProviders(<CapacityForecast />);
    const check = await screen.findByRole('button', {
      name: 'Check prices',
    });
    await user.click(check);
    await waitFor(() =>
      expect(infosystemTemplatesCapacityQuote).toHaveBeenLastCalledWith({
        body: expect.objectContaining({
          exact: true,
          offering: 'off-a',
          // Year 1 of what runs today: Production, 2 vCPU and 4 GB RAM.
          sizings: [
            { key: expect.stringMatching(/:1$/), sizing: { vcpu: 2, ram: 4 } },
          ],
        }),
      }),
    );
    // 2 vCPU at 10 and 4 GB at 2 a month.
    await waitFor(() =>
      expect(notify.showSuccess).toHaveBeenCalledWith(
        expect.stringMatching(
          /with its discounts and credit: €28\.00 \/ month/,
        ),
      ),
    );
  });
});
