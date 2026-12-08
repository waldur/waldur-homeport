import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { OfferingSetupWarnings } from './OfferingSetupWarnings';
import { useOfferingUserWarnings } from './useOfferingUserWarnings';

// Render the slot in place.
vi.mock('@/navigation/slots', () => ({
  LayoutSlot: ({ children }) => <>{children}</>,
}));

vi.mock('./useOfferingUserWarnings', () => ({
  useOfferingUserWarnings: vi.fn(),
  offeringUserWarningsQueryKey: (uuid: string) => [
    'offering-user-warnings',
    uuid,
  ],
}));

const offering = { uuid: 'o1', customer_uuid: 'c1' };
const go = vi.fn();

describe('OfferingSetupWarnings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({ stateService: { go } } as any);
    vi.mocked(useOfferingUserWarnings).mockReturnValue({
      data: {
        offering_warnings: [
          { code: 'usernames_disabled', count: 3 },
          { code: 'usernames_not_generated', count: 2 },
          { code: 'agent_disconnected', count: 1 },
        ],
      },
    } as any);
  });

  it('shows only the setup warnings', () => {
    renderWithProviders(
      <OfferingSetupWarnings offering={offering} isAdmin={false} />,
    );
    expect(screen.getByText('Open user management')).toBeInTheDocument();
    expect(screen.getByText('Open dashboard')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('opens the User management tab of the edit page', async () => {
    renderWithProviders(
      <OfferingSetupWarnings offering={offering} isAdmin={false} />,
    );
    await userEvent.click(screen.getByText('Open user management'));
    // The edit page's tabs are its leaves; `integration` opens General.
    expect(go).toHaveBeenCalledWith('marketplace-offering-update', {
      offering_uuid: 'o1',
      uuid: 'c1',
      tab: 'user-management',
    });
  });

  it('loads the warnings again when the offering is loaded again', () => {
    const { rerender, queryClient } = renderWithProviders(
      <OfferingSetupWarnings offering={offering} isAdmin={false} />,
    );
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    rerender(<OfferingSetupWarnings offering={offering} isAdmin={false} />);
    expect(invalidate).not.toHaveBeenCalled();
    // An edit: the page fetches the offering and passes the new object.
    rerender(
      <OfferingSetupWarnings offering={{ ...offering }} isAdmin={false} />,
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['offering-user-warnings', 'o1'],
    });
  });

  it('renders nothing when the warnings cannot be loaded', () => {
    vi.mocked(useOfferingUserWarnings).mockReturnValue({
      data: undefined,
    } as any);
    const { container } = renderWithProviders(
      <OfferingSetupWarnings offering={offering} isAdmin={false} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
