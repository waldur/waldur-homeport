import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { InvitationsList } from './InvitationsList';

const { tableProps } = vi.hoisted(() => ({
  tableProps: { value: null as any },
}));

vi.mock('waldur-table/src/BaseTable', () => ({
  default: (props) => {
    tableProps.value = props;
    const status = props.columns.find((column) => column?.title === 'Status');
    return status.render({ row: { state: 'project' } });
  },
}));

describe('InvitationsList', () => {
  it('names the status instead of printing its code', () => {
    renderWithProviders(<InvitationsList table={{}} hideRole={false} />);
    expect(screen.getByText('Pending project start')).toBeInTheDocument();
  });

  it('offers to search again only where there is a search', () => {
    renderWithProviders(
      <InvitationsList table={{}} hideRole={false} hasActionBar={false} />,
    );
    expect(tableProps.value.placeholderHasRetry).toBe(false);
  });
});
