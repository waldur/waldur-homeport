import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DnsZoneSharingBadge } from './DnsZonesList';

const renderBadge = (zone) =>
  render(<DnsZoneSharingBadge zone={{ is_owned: true, ...zone } as any} />);

describe('DnsZoneSharingBadge', () => {
  it('shows a dash for a zone shared with nobody', () => {
    renderBadge({ shares: [] });
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('uses the singular for one tenant', () => {
    renderBadge({ shares: [{ uuid: 'a' }] });
    expect(screen.getByText('Shared with 1 tenant')).toBeInTheDocument();
  });

  it('counts several tenants', () => {
    renderBadge({ shares: [{ uuid: 'a' }, { uuid: 'b' }] });
    expect(screen.getByText('Shared with 2 tenants')).toBeInTheDocument();
  });

  it('marks a zone another project shares with the tenant', () => {
    renderBadge({ is_owned: false });
    expect(screen.getByText('Shared with this tenant')).toBeInTheDocument();
  });
});
