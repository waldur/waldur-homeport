import { getIconUrl } from 'waldur-api-client';
import {
  ConfiguredSidebarStyle,
  isSidebarBackgroundDark,
  resolveSidebarStyle,
  ThemeName,
} from 'waldur-design-tokens';
import { translate } from 'waldur-i18n-runtime';
import { WaldurLogo } from 'waldur-ui';

/** The branding settings the sidebar logo is drawn from (WALDUR_CORE). */
export interface SidebarLogoSettings {
  SIDEBAR_LOGO?: string | null;
  SIDEBAR_LOGO_DARK?: string | null;
  SIDEBAR_LOGO_MOBILE?: string | null;
  SIDEBAR_STYLE?: string | null;
  SHORT_PAGE_TITLE?: string | null;
}

/**
 * Where the sidebar's logos are served from: the dark variant on a dark
 * sidebar when one is uploaded, else the regular one; the compact mark for
 * the collapsed rail only alongside a full logo. Undefined when none is
 * uploaded.
 */
export const getSidebarLogoSources = (
  settings: SidebarLogoSettings,
  theme: ThemeName,
  iconUrl: (name: string) => string = getIconUrl,
) => {
  const sidebarTheme = resolveSidebarStyle(
    (settings.SIDEBAR_STYLE || 'dark') as ConfiguredSidebarStyle,
    theme,
  );
  const logo =
    isSidebarBackgroundDark(sidebarTheme) && settings.SIDEBAR_LOGO_DARK
      ? iconUrl('sidebar_logo_dark')
      : settings.SIDEBAR_LOGO
        ? iconUrl('sidebar_logo')
        : undefined;
  const mobileLogo =
    logo && settings.SIDEBAR_LOGO_MOBILE
      ? iconUrl('sidebar_logo_mobile')
      : undefined;
  return { logo, mobileLogo };
};

interface SidebarLogoProps {
  /** The full logo's URL; without one the deployment's title shows. */
  logo?: string;
  /** The compact mark the collapsed rail swaps to. */
  mobileLogo?: string;
  /** The deployment's short title: the logo's alt text, or the text shown
   * when there is no logo. */
  title?: string | null;
}

/**
 * The deployment's logo in the sidebar's brand row, the same in the portal
 * and every micro-app. The caller wraps it in its own link.
 */
export const SidebarLogo = ({ logo, mobileLogo, title }: SidebarLogoProps) => {
  const alt = translate('{title} logo', { title: title ?? '' });
  if (logo && mobileLogo) {
    return (
      <>
        {/* The collapsed rail swaps to the compact mark rather than hiding
            the brand row: with both hidden it would have no mark at all. */}
        <img
          src={mobileLogo}
          alt={alt}
          className="hidden max-h-7 max-w-12 group-data-[collapsible=icon]/panel:block"
        />
        <img
          src={logo}
          alt={alt}
          // Only capped, so the browser keeps the image's own aspect ratio.
          className="block max-h-7 max-w-[190px] group-data-[collapsible=icon]/panel:hidden"
        />
      </>
    );
  }
  if (logo) {
    // No compact mark: hidden in the collapsed rail rather than squeezed.
    return (
      <img
        src={logo}
        alt={alt}
        className="max-h-7 max-w-[190px] group-data-[collapsible=icon]/panel:sr-only"
      />
    );
  }
  if (title) {
    return (
      <h3 className="m-0 truncate text-lg font-semibold text-[var(--nav-item-text)] group-data-[collapsible=icon]/panel:sr-only">
        {title}
      </h3>
    );
  }
  // Settings not loaded (or no title at all): the built-in mark.
  return <WaldurLogo />;
};
