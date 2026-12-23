import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  OrderSummaryRows,
  resourceNameRepeatsProject,
} from './OrderSummaryRows';

const PROJECT =
  'EHPC-AIF-FL / EHPC-AIF-2026FL01-1169 / TRACE (Transparent Research and Claim Evidence): Unlocking flexible knowledge graphs through an atomic-claims architecture';

const order = (resourceName: string, projectName = PROJECT): any => ({
  uuid: 'order-1',
  type: 'Create',
  attributes: { name: resourceName },
  project_name: projectName,
  customer_name: 'Customer',
  offering_name: 'Offering',
});

describe('resourceNameRepeatsProject', () => {
  it('is true when the names are the same', () => {
    expect(resourceNameRepeatsProject(order(PROJECT))).toBe(true);
  });

  it('is true when the resource name is the project name cut short', () => {
    expect(
      resourceNameRepeatsProject(order(PROJECT.slice(0, 148).trim())),
    ).toBe(true);
  });

  it('is true when the resource name is cut mid-word at the 150 limit', () => {
    const resourceName = PROJECT.slice(0, 150);
    expect(resourceName.endsWith('atomic-claims a')).toBe(true);
    expect(resourceNameRepeatsProject(order(resourceName))).toBe(true);
  });

  it('is false when a short resource name only begins the project name', () => {
    expect(
      resourceNameRepeatsProject(order('Climate', 'Climate modelling')),
    ).toBe(false);
  });

  it('is true when short names are the same', () => {
    expect(resourceNameRepeatsProject(order('Project', 'Project'))).toBe(true);
  });

  it('is false when the names differ', () => {
    expect(resourceNameRepeatsProject(order('vm-1', 'Project'))).toBe(false);
  });

  it('is false when the order has no resource name', () => {
    expect(
      resourceNameRepeatsProject({ ...order(''), resource_name: '' }),
    ).toBe(false);
  });

  it('falls back to resource_name', () => {
    expect(
      resourceNameRepeatsProject({
        ...order(''),
        resource_name: PROJECT,
      }),
    ).toBe(true);
  });
});

describe('OrderSummaryRows', () => {
  it('shows the full project name once when the resource repeats it', () => {
    renderWithProviders(
      <OrderSummaryRows order={order(PROJECT.slice(0, 148).trim())} />,
    );
    expect(screen.getByText('Resource / Project')).toBeInTheDocument();
    expect(screen.getAllByText(PROJECT)).toHaveLength(1);
    expect(screen.queryByText('Project')).not.toBeInTheDocument();
  });

  it('shows separate rows when the names differ', () => {
    renderWithProviders(<OrderSummaryRows order={order('vm-1', 'Project')} />);
    expect(screen.getByText('Resource')).toBeInTheDocument();
    expect(screen.getByText('vm-1')).toBeInTheDocument();
    expect(screen.queryByText('Resource / Project')).not.toBeInTheDocument();
  });
});
