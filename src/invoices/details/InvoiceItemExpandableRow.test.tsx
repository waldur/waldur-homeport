import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { marketplaceOpenstackServerUsagesList } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { InvoiceItemExpandableRow } from './InvoiceItemExpandableRow';

const item = (overrides: object) =>
  ({
    uuid: 'item',
    name: 'Item name',
    start: '2026-11-01T00:00:00Z',
    end: '2026-11-30T23:59:59Z',
    unit: 'month',
    quantity: '1',
    unit_price: '10.00',
    price: '10.00',
    total: '10.00',
    details: {},
    ...overrides,
  }) as any;

const renderRow = (items: any[]) =>
  renderWithProviders(
    <InvoiceItemExpandableRow
      row={{ hasPlanChange: false } as any}
      invoice={{ uuid: 'inv', state: 'pending', year: 2026, month: 11 } as any}
      items={items}
      showPrice
      refresh={() => undefined}
    />,
  );

describe('InvoiceItemExpandableRow', () => {
  it('names an item by its component when it has one', () => {
    renderRow([
      item({
        name: 'Long generated name',
        details: { offering_component_name: 'CPU hours' },
      }),
    ]);

    expect(screen.getByText('CPU hours')).toBeInTheDocument();
  });

  it('falls back to the item name when there is no component', () => {
    renderRow([
      item({ uuid: 'a', name: 'Arrow consumption: Fabrikam Azure' }),
      item({ uuid: 'b', name: 'Arrow consumption adjustment: Fabrikam Azure' }),
    ]);

    expect(
      screen.getByText('Arrow consumption: Fabrikam Azure'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Arrow consumption adjustment: Fabrikam Azure'),
    ).toBeInTheDocument();
  });

  describe('GPU line of a VPC', () => {
    const gpuItem = item({
      unit: 'quantity',
      quantity: '40.00',
      price: '100.00',
      billing_type: 'usage',
      resource_uuid: 'vpc',
      details: {
        offering_type: 'OpenStack.Tenant',
        offering_component_type: 'B200',
        offering_component_name: 'NVIDIA B200 GPU',
        plan_uuid: 'plan',
      },
    });
    const usage = (server_name: string, hours: string, overrides = {}) => ({
      uuid: server_name,
      server_name,
      usage: hours,
      component_type: 'B200',
      plan_uuid: 'plan',
      ...overrides,
    });

    it('opens the hours and cost of each virtual machine', async () => {
      vi.mocked(marketplaceOpenstackServerUsagesList).mockResolvedValue({
        // No response: getAllPages stops after a result without one.
        data: [
          usage('trainer', '30.000000'),
          usage('inference', '10.000000'),
          usage('other-plan-vm', '5.000000', { plan_uuid: 'other' }),
        ],
      } as any);
      renderRow([gpuItem]);
      await userEvent.click(await screen.findByText('Show virtual machines'));

      expect(screen.getByRole('row', { name: /trainer/ })).toHaveTextContent(
        /30.*75\.00/,
      );
      expect(screen.getByRole('row', { name: /inference/ })).toHaveTextContent(
        /10.*25\.00/,
      );
      expect(screen.queryByText(/other-plan-vm/)).toBeNull();
      expect(
        vi.mocked(marketplaceOpenstackServerUsagesList).mock.calls[0][0].query,
      ).toMatchObject({
        resource_uuid: 'vpc',
        billing_period_year: 2026,
        billing_period_month: 11,
      });
    });

    it('asks for nothing when no line is billed by VPC usage', () => {
      vi.mocked(marketplaceOpenstackServerUsagesList).mockClear();
      renderRow([item({ details: { offering_component_name: 'CPU' } })]);
      expect(marketplaceOpenstackServerUsagesList).not.toHaveBeenCalled();
    });
  });
});
