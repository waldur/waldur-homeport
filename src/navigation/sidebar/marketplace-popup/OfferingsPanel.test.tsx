import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplacePublicOfferingsList } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { OfferingsPanel } from './OfferingsPanel';

const mockEntries = (entries: object[]) =>
  vi
    .mocked(marketplacePublicOfferingsList)
    .mockImplementation((({ query }) =>
      Promise.resolve(
        mockListResponse(query.collapse_child_offerings ? entries : []),
      )) as any);

// jsdom has no layout, and the virtual list draws only the rows that fit.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: 0,
      })),
    getTotalSize: () => 0,
    measureElement: () => undefined,
  }),
}));

const lastOfferings = [];
const customer = { uuid: 'customer' };
const category = { uuid: 'vm' };

const panel = (project) => (
  <OfferingsPanel
    lastOfferings={lastOfferings}
    customer={customer}
    project={project}
    category={category}
    filter=""
    goBack={vi.fn()}
  />
);

const renderPanel = (project) => renderWithProviders(panel(project));

describe('OfferingsPanel for a project without a matching tenant', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom has no scrolling.
    Element.prototype.scrollTo = vi.fn();
  });

  it('leads to ordering a private cloud first', async () => {
    mockEntries([
      {
        uuid: 'vm-ee01',
        name: 'Virtual machine in EE01',
        parent_uuid: 'ee01',
        parent_name: 'EE01',
        aggregated_offering_count: 0,
      },
    ]);
    renderPanel({ uuid: 'project' });

    expect(await screen.findByText(/Order one first/)).toBeInTheDocument();
    expect(screen.getByTestId('offering-item')).toHaveAttribute(
      'data-uuid',
      'ee01',
    );
  });

  it("leads to the cloud's order form when the search matched only the cloud", async () => {
    mockEntries([
      {
        uuid: 'vm-ee02',
        name: 'Virtual machine in EE02',
        parent_uuid: 'ee02',
        parent_name: 'EE02',
        aggregated_offering_count: 1,
      },
    ]);
    renderPanel({ uuid: 'project' });

    expect(
      await screen.findByText('Virtual machine in EE02'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Order one first/)).not.toBeInTheDocument();
  });

  it('says so when there is nothing to order', async () => {
    mockEntries([]);
    renderPanel({ uuid: 'project' });
    expect(
      await screen.findByText('There are no offerings.'),
    ).toBeInTheDocument();
  });

  it('keeps the hint when other offerings share the category', async () => {
    vi.mocked(marketplacePublicOfferingsList).mockImplementation((({ query }) =>
      Promise.resolve(
        mockListResponse(
          query.collapse_child_offerings
            ? [
                {
                  uuid: 'vm-ee01',
                  parent_uuid: 'ee01',
                  parent_name: 'EE01',
                  aggregated_offering_count: 0,
                },
              ]
            : [{ uuid: 'vmware', name: 'VMware VM' }],
        ),
      )) as any);
    renderPanel({ uuid: 'project' });
    expect(await screen.findByText(/Order one first/)).toBeInTheDocument();
  });

  it("ignores a late response with another project's tenants", async () => {
    let answerFirst: (value: unknown) => void;
    vi.mocked(marketplacePublicOfferingsList).mockImplementation((({
      query,
    }) =>
      query.collapse_child_offerings
        ? Promise.resolve(
            mockListResponse([
              {
                uuid: 'vm-ee01',
                parent_uuid: 'ee01',
                parent_name: 'EE01',
                aggregated_offering_count: 0,
              },
            ]),
          )
        : query.project_uuid === 'slow'
          ? new Promise((resolve) => (answerFirst = resolve))
          : Promise.resolve(mockListResponse([]))) as any);
    const { rerender } = renderPanel({ uuid: 'slow' });
    rerender(panel({ uuid: 'current' }));
    expect(await screen.findByText(/Order one first/)).toBeInTheDocument();

    await act(() => {
      answerFirst(
        mockListResponse([
          { uuid: 'x', name: 'Virtual machine in X', scope_name: 'X' },
        ]),
      );
      return Promise.resolve();
    });
    // A tenant row would have replaced the hint.
    expect(screen.getByText(/Order one first/)).toBeInTheDocument();
  });

  it.each([
    ['blocks a tenant that is not OK', 'EE01', 0],
    ["does not block a cloud by its connection's state", null, 1],
  ])('%s', async (_, parent_name, buttons) => {
    vi.mocked(marketplacePublicOfferingsList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'x',
          name: 'Offering X',
          scope_name: 'Scope',
          scope_state: 'UPDATING',
          parent_name,
        },
      ]),
    );
    renderPanel({ uuid: 'project' });
    await screen.findByText('Offering X');
    expect(
      screen.queryAllByRole('button', { name: /Offering X/ }),
    ).toHaveLength(buttons);
  });
});
