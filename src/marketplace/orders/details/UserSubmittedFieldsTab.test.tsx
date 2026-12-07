import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  getSubmittedFields,
  UserSubmittedFieldsTab,
} from './UserSubmittedFieldsTab';

const options: any = {
  order: ['size', 'name', 'unused'],
  options: {
    size: { type: 'integer', label: 'Disk size' },
    name: { type: 'string', label: 'Cluster name' },
    unused: { type: 'string', label: 'Never answered' },
  },
};

// Stored across groups: the order form asks Main first, then Networking.
const groupedOptions: any = {
  order: ['vpn', 'name', 'subnet', 'size'],
  options: {
    vpn: { type: 'boolean', label: 'VPN', group: 'networking' },
    name: { type: 'string', label: 'Name' },
    subnet: { type: 'string', label: 'Subnet', group: 'networking' },
    size: { type: 'integer', label: 'Size' },
  },
};

describe('getSubmittedFields', () => {
  it("lists the offering's inputs in its order, under their labels, then the rest", () => {
    expect(
      getSubmittedFields({ extra: 1, name: 'demo', size: 10 }, options),
    ).toEqual([
      { key: 'size', label: 'Disk size', value: 10 },
      { key: 'name', label: 'Cluster name', value: 'demo' },
      { key: 'extra', label: 'extra', value: 1 },
    ]);
  });

  it('lists inputs by group, then in order, as the order form asks them', () => {
    expect(
      getSubmittedFields(
        { size: 1, subnet: '10.0.0.0/24', vpn: true, name: 'demo' },
        groupedOptions,
      ).map(({ key }) => key),
    ).toEqual(['name', 'size', 'vpn', 'subnet']);
  });

  it('keeps the submitted order and keys when the offering has no options', () => {
    expect(getSubmittedFields({ b: 1, a: 2 }, undefined)).toEqual([
      { key: 'b', label: 'b', value: 1 },
      { key: 'a', label: 'a', value: 2 },
    ]);
  });

  it('lists nothing for an order without attributes', () => {
    expect(getSubmittedFields(undefined, options)).toEqual([]);
  });
});

describe('UserSubmittedFieldsTab', () => {
  it('shows the values under the option labels', () => {
    renderWithProviders(
      <UserSubmittedFieldsTab
        order={{ attributes: { name: 'demo', size: 10 } }}
        offering={{ options }}
      />,
    );
    const labels = screen
      .getAllByText(/Disk size|Cluster name/)
      .map((node) => node.textContent);
    expect(labels).toEqual(['Disk size', 'Cluster name']);
  });

  it('shows the key under the label, and values as JSON', () => {
    renderWithProviders(
      <UserSubmittedFieldsTab
        order={{ attributes: { name: 'demo', extra: 1 } }}
        offering={{ options }}
      />,
    );
    // The key, for the API and support, under the current label.
    expect(screen.getByText('Cluster name')).toBeInTheDocument();
    expect(screen.getByText('name')).toBeInTheDocument();
    // Strings keep their quotes, so "10" and 10 can be told apart.
    expect(screen.getByText('"demo"')).toBeInTheDocument();
    // An attribute that is not an option is shown once, under its key.
    expect(screen.getAllByText('extra')).toHaveLength(1);
  });
});
