import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminArrowCustomerMappingsLinkResource } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { SuggestedMatches } from './SuggestedMatches';

const renderComponent = (props) => {
  return renderWithProviders(<SuggestedMatches {...props} />);
};

const mockSuggestions = [
  {
    resource_name: 'Resource High',
    resource_uuid: 'uuid-high',
    license_reference: 'REF-HIGH',
    license_name: 'License High',
    confidence: 0.9,
  },
  {
    resource_name: 'Resource Medium',
    resource_uuid: 'uuid-med',
    license_reference: 'REF-MED',
    confidence: 0.6,
  },
  {
    resource_name: 'Resource Low',
    resource_uuid: 'uuid-low',
    license_reference: 'REF-LOW',
    confidence: 0.3,
  },
];

const mappingUuid = 'mapping-123';

describe('SuggestedMatches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing if no suggestions', () => {
    renderComponent({ mappingUuid, suggestions: [] });
    expect(screen.queryByText('Suggested Matches')).not.toBeInTheDocument();
  });

  it('renders suggestions table', () => {
    renderComponent({ mappingUuid, suggestions: mockSuggestions });

    expect(screen.getByText('Suggested Matches')).toBeInTheDocument();
    expect(screen.getByText('Resource High')).toBeInTheDocument();
    expect(screen.getByText('Resource Medium')).toBeInTheDocument();
    expect(screen.getByText('Resource Low')).toBeInTheDocument();

    // Check confidence badges
    expect(screen.getByText('90%')).toHaveAttribute('data-variant', 'success');
    expect(screen.getByText('60%')).toHaveAttribute('data-variant', 'warning');
    expect(screen.getByText('30%')).toHaveAttribute(
      'data-variant',
      'secondary',
    );
  });

  it('calls adminArrowCustomerMappingsLinkResource when Link is picked from the row menu', async () => {
    const user = userEvent.setup();
    vi.mocked(adminArrowCustomerMappingsLinkResource).mockResolvedValue({
      data: {},
    } as any);

    renderComponent({ mappingUuid, suggestions: mockSuggestions });

    // First row (high confidence): open its row menu, then pick Link.
    await user.click(screen.getAllByRole('button', { name: 'Actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: /Link/ }));

    await waitFor(() => {
      expect(adminArrowCustomerMappingsLinkResource).toHaveBeenCalledWith({
        path: { uuid: mappingUuid },
        body: {
          resource_uuid: 'uuid-high',
          license_reference: 'REF-HIGH',
        },
      });
    });
  });

  it('cannot be fired again while a link request is running', async () => {
    const user = userEvent.setup();
    vi.mocked(adminArrowCustomerMappingsLinkResource).mockReturnValue(
      new Promise(() => {}) as any,
    );
    renderComponent({ mappingUuid, suggestions: mockSuggestions });

    await user.click(screen.getAllByRole('button', { name: 'Actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: /Link/ }));
    await waitFor(() =>
      expect(adminArrowCustomerMappingsLinkResource).toHaveBeenCalledTimes(1),
    );

    // Neither on the same row nor on another.
    for (const index of [0, 1]) {
      await user.click(
        screen.getAllByRole('button', { name: 'Actions' })[index],
      );
      const link = await screen.findByRole('menuitem', { name: /Link/ });
      expect(link).toHaveAttribute('aria-disabled', 'true');
      await user.keyboard('{Escape}');
    }
    expect(adminArrowCustomerMappingsLinkResource).toHaveBeenCalledTimes(1);
  });
});
