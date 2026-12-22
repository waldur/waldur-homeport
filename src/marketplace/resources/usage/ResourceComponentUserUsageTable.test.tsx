import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { ResourceComponentUsageTable } from './ResourceComponentUsageTable';
import { ResourceComponentUserUsageTable } from './ResourceComponentUserUsageTable';

const useTableSpy = vi.fn();
const resetPagination = vi.fn();

// Capture the config `useTable` receives so we can assert on the built filter,
// and bypass the real React Query / SDK fetch.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: (config: any) => {
    useTableSpy(config);
    return { rows: [], pagination: {}, resetPagination };
  },
}));

const tableSpy = vi.fn();

// The heavy Table is irrelevant here; capture the columns it would render.
vi.mock('@/table/Table', () => ({
  default: (props: any) => {
    tableSpy(props);
    return null;
  },
}));

// No active filter form values in these tests.
vi.mock('waldur-table/src/useFilterValues', () => ({
  useFilterValues: () => ({}),
}));

// Keep the filter panel out of the render tree (and its top-level date setup).
vi.mock('./ResourceUsageFilter', () => ({
  ResourceUsageFilter: () => null,
  RESOURCE_USAGE_FILTER_FORM_ID: 'ResourceUsageFilterForm',
}));

// A marketplace Resource's `resource_uuid` (backend/scope uuid) differs from its
// own `uuid`; the user-usages endpoint filters on the latter.
const resource = {
  uuid: 'marketplace-uuid',
  resource_uuid: 'backend-scope-uuid',
};
const offeringComponent = { type: 'cpu', name: 'CPU', measured_unit: 'hours' };

describe('ResourceComponentUserUsageTable', () => {
  it("queries user usage by the resource's own uuid, not the backend scope uuid", () => {
    useTableSpy.mockClear();

    render(
      <ResourceComponentUserUsageTable
        resource={resource as any}
        offeringComponent={offeringComponent as any}
        portal={{}}
      />,
    );

    const { filter } = useTableSpy.mock.calls[0][0];
    // Regression guard: previously sent `resource.resource_uuid`, leaking every
    // resource's per-user usage to staff.
    expect(filter.resource_uuid).toBe('marketplace-uuid');
    expect(filter.type).toBe('cpu');
  });
  it('labels a row with its billing period, not the time it was reported', () => {
    tableSpy.mockClear();

    render(
      <ResourceComponentUserUsageTable
        resource={resource as any}
        offeringComponent={offeringComponent as any}
        portal={{}}
      />,
    );

    const { columns } = tableSpy.mock.calls[0][0];
    const column = columns.find((c) => c.title === 'Date');
    // August usage reported on 2 September must still read as August.
    const { container } = render(
      column.render({
        row: { date: '2026-09-02T10:00:00Z', billing_period: '2026-08-01' },
      }),
    );
    expect(container.textContent).toBe('August 2026');
  });

  it('shows exactly the selected users, which the API cannot match', async () => {
    useTableSpy.mockClear();
    const row = (username: string) => ({ username, usage: 1 });
    vi.mocked(sdk.marketplaceComponentUserUsagesList).mockResolvedValue({
      data: [row('ann'), row('joann'), row('bob'), row('carl')],
      response: { headers: new Headers() },
    } as any);

    render(
      <ResourceComponentUserUsageTable
        resource={resource as any}
        offeringComponent={offeringComponent as any}
        users={[
          { offering_user_username: 'ann' },
          { offering_user_username: 'bob' },
        ]}
        portal={{}}
      />,
    );

    const { fetchData, filter } = useTableSpy.mock.calls[0][0];
    const page = await fetchData({ currentPage: 1, pageSize: 10, filter });

    expect(page.rows.map((r) => r.username)).toEqual(['ann', 'bob']);
    expect(page.resultCount).toBe(2);
    const { query } = vi.mocked(sdk.marketplaceComponentUserUsagesList).mock
      .calls[0][0];
    expect(query).toMatchObject({
      resource_uuid: 'marketplace-uuid',
      type: 'cpu',
    });
    expect(query).not.toHaveProperty('usernames');
  });

  it('goes back to the first page when the selection changes', () => {
    resetPagination.mockClear();
    const table = (users) => (
      <ResourceComponentUserUsageTable
        resource={resource as any}
        offeringComponent={offeringComponent as any}
        users={users}
        portal={{}}
      />
    );
    const ann = [{ offering_user_username: 'ann' }];
    const { rerender } = render(table(ann));
    rerender(table(ann));
    expect(resetPagination).not.toHaveBeenCalled();

    rerender(table([...ann, { offering_user_username: 'bob' }]));
    expect(resetPagination).toHaveBeenCalledTimes(1);
  });

  it('does not share its sorting with the total usages table', () => {
    useTableSpy.mockClear();
    const props = {
      resource: resource as any,
      offeringComponent: offeringComponent as any,
      portal: {},
    };
    render(<ResourceComponentUserUsageTable {...props} />);
    render(<ResourceComponentUsageTable {...props} />);

    const tables = useTableSpy.mock.calls.map(([config]) => config.table);
    expect(new Set(tables).size).toBe(2);
  });
});
