import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getSidebarLogoSources, SidebarLogo } from './SidebarLogo';

const iconUrl = (name: string) => `/icons/${name}/`;

describe('getSidebarLogoSources', () => {
  it('serves the uploaded logo, and the compact mark beside it', () => {
    expect(
      getSidebarLogoSources(
        { SIDEBAR_LOGO: 'logo.png', SIDEBAR_LOGO_MOBILE: 'mark.png' },
        'light',
        iconUrl,
      ),
    ).toEqual({
      logo: '/icons/sidebar_logo/',
      mobileLogo: '/icons/sidebar_logo_mobile/',
    });
  });

  it('serves the dark variant on a dark sidebar', () => {
    expect(
      getSidebarLogoSources(
        {
          SIDEBAR_STYLE: 'dark',
          SIDEBAR_LOGO: 'logo.png',
          SIDEBAR_LOGO_DARK: 'logo-dark.png',
        },
        'light',
        iconUrl,
      ).logo,
    ).toBe('/icons/sidebar_logo_dark/');
  });

  it('keeps the regular logo on a light sidebar', () => {
    expect(
      getSidebarLogoSources(
        {
          SIDEBAR_STYLE: 'light',
          SIDEBAR_LOGO: 'logo.png',
          SIDEBAR_LOGO_DARK: 'logo-dark.png',
        },
        'light',
        iconUrl,
      ).logo,
    ).toBe('/icons/sidebar_logo/');
  });

  it('serves nothing when no logo is uploaded', () => {
    expect(
      getSidebarLogoSources(
        { SIDEBAR_LOGO_MOBILE: 'mark.png' },
        'light',
        iconUrl,
      ),
    ).toEqual({ logo: undefined, mobileLogo: undefined });
  });
});

describe('SidebarLogo', () => {
  it('swaps to the compact mark in the collapsed rail', () => {
    render(<SidebarLogo logo="/full" mobileLogo="/mark" title="Portal" />);
    const [mark, full] = screen.getAllByAltText('Portal logo');
    expect(mark).toHaveAttribute('src', '/mark');
    expect(mark).toHaveClass('group-data-[collapsible=icon]/panel:block');
    expect(full).toHaveAttribute('src', '/full');
    expect(full).toHaveClass('group-data-[collapsible=icon]/panel:hidden');
  });

  it('keeps a lone logo readable but hidden in the collapsed rail', () => {
    render(<SidebarLogo logo="/full" title="Portal" />);
    expect(screen.getByAltText('Portal logo')).toHaveClass(
      'group-data-[collapsible=icon]/panel:sr-only',
    );
  });

  it("shows the deployment's title without a logo", () => {
    render(<SidebarLogo title="Portal" />);
    expect(screen.getByRole('heading', { name: 'Portal' })).toBeInTheDocument();
  });

  it('falls back to the built-in mark without settings', () => {
    render(<SidebarLogo />);
    expect(screen.getByText('WALDUR')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
