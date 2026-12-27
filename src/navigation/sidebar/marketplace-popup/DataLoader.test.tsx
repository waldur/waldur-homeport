import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceCategoriesList,
  marketplaceCategoryGroupsList,
  marketplacePublicOfferingsList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { DataLoader } from './DataLoader';

const PINNED = 'Existing private clouds';
const customer = { uuid: 'customer' };
const project = { uuid: 'project' };

const loader = (props = {}) => (
  <DataLoader filter="" customer={customer} project={project} {...props} />
);

describe('DataLoader', () => {
  let tenants: object[];

  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom has no scrolling.
    Element.prototype.scrollTo = vi.fn();
    tenants = [
      {
        uuid: 'vm',
        name: 'Virtual machine in Standby',
        scope_name: 'Standby',
        parent_name: 'EE02',
      },
    ];
    vi.mocked(marketplaceCategoryGroupsList).mockResolvedValue(
      mockListResponse([]),
    );
    vi.mocked(marketplaceCategoriesList).mockResolvedValue(
      mockListResponse([{ uuid: 'hpc', title: 'HPC', offering_count: 1 }]),
    );
    vi.mocked(marketplacePublicOfferingsList).mockImplementation((({ query }) =>
      Promise.resolve(
        mockListResponse(query.shared === false ? tenants : []),
      )) as any);
  });

  const opened = () =>
    vi
      .mocked(marketplacePublicOfferingsList)
      .mock.calls.some(
        ([{ query }]) => query.shared === false && query.page_size > 1,
      );

  it("opens the project's private clouds at once", async () => {
    renderWithProviders(loader());
    expect(await screen.findByText(PINNED)).toBeInTheDocument();
    await vi.waitFor(() => expect(opened()).toBe(true));
  });

  it('leaves the category the user has opened', async () => {
    const { rerender } = renderWithProviders(loader({ project: undefined }));
    await userEvent.click(await screen.findByText('HPC'));
    rerender(loader());
    expect(await screen.findByText(PINNED)).toBeInTheDocument();
    expect(opened()).toBe(false);
  });

  it.each([
    ['without a project', { project: undefined }, true],
    ['when importing', { importableOfferings: true }, true],
    ['when the project has no private cloud', {}, false],
  ])('is not pinned %s', async (_, props, hasTenants) => {
    if (!hasTenants) tenants = [];
    renderWithProviders(loader(props));
    expect(await screen.findByText('HPC')).toBeInTheDocument();
    expect(screen.queryByText(PINNED)).not.toBeInTheDocument();
  });

  it('closes when switching to a project without a private cloud', async () => {
    const { rerender } = renderWithProviders(loader());
    expect(await screen.findByText(PINNED)).toBeInTheDocument();
    expect(await screen.findByTestId('offering-listing')).toBeInTheDocument();

    tenants = [];
    rerender(loader({ project: { uuid: 'other' } }));
    await vi.waitFor(() =>
      expect(screen.queryByText(PINNED)).not.toBeInTheDocument(),
    );
    expect(screen.queryByTestId('offering-listing')).not.toBeInTheDocument();
  });

  it('keeps the entry open while a search is counted', async () => {
    const { rerender } = renderWithProviders(loader());
    expect(await screen.findByTestId('offering-listing')).toBeInTheDocument();

    vi.mocked(marketplacePublicOfferingsList).mockImplementation(
      (() => new Promise(() => {})) as any,
    );
    rerender(loader({ filter: 'standby' }));
    expect(screen.getByTestId('offering-listing')).toBeInTheDocument();
  });
});
