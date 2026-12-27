import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from '@uirouter/react';
import { useForm } from 'react-final-form';
import { useSelector } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';
import { useCustomer, useProject } from '@/workspace/hooks';
import { getResource } from '@/workspace/selectors';

import { sidebarResourcesFilterSelector } from '../resources-filter/utils';

import { MarketplacePopup } from './MarketplacePopup';

vi.mock('react-redux', async (original) => ({
  ...(await original<object>()),
  useDispatch: () => vi.fn(),
  useSelector: vi.fn(),
}));
vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ children }) => <div>{children}</div>,
}));
vi.mock('./DataLoader', () => ({
  DataLoader: ({ customer, project }) => (
    <output data-has-url={Boolean(customer?.url)}>
      {[customer?.name, project?.name].join(' / ')}
    </output>
  ),
}));
vi.mock('@/marketplace/orders/OrganizationAutocomplete', () => ({
  OrganizationAutocomplete: () => {
    const form = useForm();
    return (
      <button onClick={() => form.change('organization', undefined)}>
        clear organization
      </button>
    );
  },
}));
vi.mock('@/marketplace/resources/list/ProjectAutocomplete', () => ({
  ProjectAutocomplete: () => {
    const form = useForm();
    return (
      <button
        onClick={() =>
          form.change('project', {
            uuid: 'picked',
            name: 'Picked',
            customer_uuid: 'filter-org',
          })
        }
      >
        pick project
      </button>
    );
  },
}));

const resource = {
  customer_uuid: 'org',
  customer_name: 'Org',
  project_uuid: 'project',
  project_name: 'Project',
};
const FILTER = { organization: { uuid: 'filter-org', name: 'Filter org' } };

const setStore = (currentResource, filters = null) =>
  vi
    .mocked(useSelector)
    .mockImplementation((selector) =>
      selector === getResource
        ? currentResource
        : selector === sidebarResourcesFilterSelector
          ? filters
          : undefined,
    );

const openOn = (name: string, uuid?: string) =>
  vi.mocked(useRouter).mockReturnValue({
    globals: { current: { name }, params: { uuid } },
  } as any);

const selected = () => screen.getByRole('status').textContent;

describe('MarketplacePopup', () => {
  beforeEach(() => {
    openOn('profile.details');
    vi.mocked(useCustomer).mockReturnValue({
      uuid: 'org',
      name: 'Org',
    } as any);
    vi.mocked(useProject).mockReturnValue({
      uuid: 'project',
      name: 'Project',
      customer_uuid: 'org',
    } as any);
    setStore(undefined, FILTER);
  });

  it.each(['project.dashboard', 'project-users', 'project-manage'])(
    'takes the project of its page %s',
    (name) => {
      openOn(name, 'project');
      renderWithProviders(<MarketplacePopup />);
      expect(selected()).toBe('Org / Project');
    },
  );

  it.each([
    ['profile.details', undefined],
    ['projects', undefined],
    ['project.dashboard', 'another'],
  ])('ignores the last visited project on %s', (name, uuid) => {
    openOn(name, uuid);
    renderWithProviders(<MarketplacePopup />);
    expect(selected()).toBe('Filter org / ');
  });

  it('takes the project of a resource that loads after opening', () => {
    const { rerender } = renderWithProviders(<MarketplacePopup />);
    setStore(resource, FILTER);
    rerender(<MarketplacePopup />);
    expect(selected()).toBe('Org / Project');
  });

  it('takes a late project after dropping an incomplete stored one', () => {
    const stored = { ...FILTER, project: { uuid: 'stored', name: 'Stored' } };
    setStore(undefined, stored);
    const { rerender } = renderWithProviders(<MarketplacePopup />);
    expect(selected()).toBe('Filter org / ');
    setStore(resource, stored);
    rerender(<MarketplacePopup />);
    expect(selected()).toBe('Org / Project');
  });

  it("keeps the caller's project when the resource loads later", () => {
    const resolve = {
      organization: { uuid: 'caller-org', name: 'Caller org' },
      project: {
        uuid: 'caller',
        name: 'Caller',
        customer_uuid: 'caller-org',
      },
    } as any;
    const { rerender } = renderWithProviders(
      <MarketplacePopup resolve={resolve} />,
    );
    setStore(resource, FILTER);
    rerender(<MarketplacePopup resolve={resolve} />);
    expect(selected()).toBe('Caller org / Caller');
  });

  it('leaves the order form to load the full organization', () => {
    vi.mocked(useCustomer).mockReturnValue({
      uuid: 'org',
      name: 'Org',
      url: '/api/customers/org/',
    } as any);
    openOn('project.dashboard', 'project');
    renderWithProviders(<MarketplacePopup />);
    expect(screen.getByRole('status')).toHaveAttribute('data-has-url', 'false');
  });

  it('keeps what the user picked before the resource has loaded', async () => {
    const { rerender } = renderWithProviders(<MarketplacePopup />);
    await userEvent.click(screen.getByText('pick project'));
    setStore(resource, FILTER);
    await act(() => {
      rerender(<MarketplacePopup />);
      return Promise.resolve();
    });
    expect(selected()).toBe('Filter org / Picked');
  });

  it('clears the project with its organization', async () => {
    setStore(resource);
    renderWithProviders(<MarketplacePopup />);
    await userEvent.click(screen.getByText('clear organization'));
    expect(selected()).toBe(' / ');
  });
});
