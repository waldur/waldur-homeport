import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { client } from 'waldur-js-client/client.gen';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { OfferingPromiseDialog } from './OfferingPromiseDialog';
import { OfferingPromiseSection } from './OfferingPromiseSection';

vi.mock('waldur-js-client/client.gen', () => ({
  client: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    // What the API client sets up on import.
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() },
      error: { use: vi.fn() },
    },
    setConfig: vi.fn(),
    getConfig: vi.fn(() => ({})),
  },
}));

const OFFERING = {
  uuid: 'o-1',
  name: 'Virtual machines',
  customer_uuid: 'c-1',
} as any;

const PROMISE = {
  url: '/api/infosystem-offering-promises/p-1/',
  uuid: 'p-1',
  offering: 'o-1',
  offering_name: 'Virtual machines',
  availability: '99.900',
  source: 'contract',
  note: 'SLA section 4',
  modified: '2026-11-20T10:00:00Z',
  modified_by_name: 'Alice',
};

describe('OfferingPromiseSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
  });
  afterEach(() => {
    vi.mocked(useUser).mockReturnValue({} as any);
  });

  it('asks for the offering promise and shows it', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: [PROMISE] } as any);
    renderWithProviders(<OfferingPromiseSection offering={OFFERING} />);
    expect(await screen.findByText('99.9%')).toBeInTheDocument();
    expect(screen.getByText('Contract')).toBeInTheDocument();
    expect(screen.getByText('SLA section 4')).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith({
      url: '/api/infosystem-offering-promises/',
      query: { offering_uuid: 'o-1' },
      throwOnError: true,
    });
  });

  it('offers to set a promise when there is none', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: [] } as any);
    renderWithProviders(<OfferingPromiseSection offering={OFFERING} />);
    expect(
      await screen.findByText('This offering promises no availability yet.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Set promise' }));
    expect(useModal().openDialog).toHaveBeenCalledWith(expect.anything(), {
      resolve: expect.objectContaining({ offering: OFFERING, promise: null }),
    });
  });

  it('removes the promise after a confirmation', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: [PROMISE] } as any);
    vi.mocked(client.delete).mockResolvedValue({} as any);
    renderWithProviders(<OfferingPromiseSection offering={OFFERING} />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove' }),
    );
    await waitFor(() =>
      expect(client.delete).toHaveBeenCalledWith({
        url: '/api/infosystem-offering-promises/{uuid}/',
        path: { uuid: 'p-1' },
        throwOnError: true,
      }),
    );
    expect(useModal().confirm).toHaveBeenCalled();
  });

  it('is read-only for a user who may not change the offering', async () => {
    vi.mocked(useUser).mockReturnValue({ permissions: [] } as any);
    vi.mocked(client.get).mockResolvedValue({ data: [PROMISE] } as any);
    renderWithProviders(<OfferingPromiseSection offering={OFFERING} />);
    expect(await screen.findByText('99.9%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });
});

describe('OfferingPromiseDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a promise for the offering', async () => {
    vi.mocked(client.post).mockResolvedValue({ data: PROMISE } as any);
    const refetch = vi.fn();
    renderWithProviders(
      <OfferingPromiseDialog
        resolve={{ offering: OFFERING, promise: null, refetch }}
      />,
    );
    await userEvent.type(screen.getByLabelText(/^Availability/), '99.95');
    await userEvent.type(screen.getByLabelText(/^Note/), 'SLA');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(client.post).toHaveBeenCalledWith({
        url: '/api/infosystem-offering-promises/',
        body: {
          offering: 'o-1',
          availability: '99.95',
          source: 'contract',
          note: 'SLA',
        },
        headers: { 'Content-Type': 'application/json' },
        throwOnError: true,
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('changes an existing promise', async () => {
    vi.mocked(client.patch).mockResolvedValue({ data: PROMISE } as any);
    renderWithProviders(
      <OfferingPromiseDialog
        resolve={{
          offering: OFFERING,
          promise: PROMISE as any,
          refetch: vi.fn(),
        }}
      />,
    );
    const availability = screen.getByLabelText(/^Availability/);
    await userEvent.clear(availability);
    await userEvent.type(availability, '99.5');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(client.patch).toHaveBeenCalledWith({
        url: '/api/infosystem-offering-promises/{uuid}/',
        path: { uuid: 'p-1' },
        body: {
          availability: '99.5',
          source: 'contract',
          note: 'SLA section 4',
        },
        headers: { 'Content-Type': 'application/json' },
        throwOnError: true,
      }),
    );
  });
});
