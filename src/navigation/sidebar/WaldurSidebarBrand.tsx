import {
  getSidebarLogoSources,
  QuickShortcutsMenu,
  SidebarLogo,
} from 'waldur-shell';
import { SidebarBrand } from 'waldur-ui';

import { getIconUrl } from '@/core/api';
import { ENV } from '@/core/config';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { useQuickShortcuts } from '@/navigation/useQuickShortcuts';
import { useTheme } from '@/theme/useTheme';

interface WaldurSidebarBrandProps {
  onToggle?: () => void;
}

/**
 * The sidebar's top row — homeport's app-specific data (shortcuts query,
 * ENV-driven logo/title config) wired into waldur-ui's own SidebarBrand,
 * which owns the actual row layout (shortcuts slot, centered logo,
 * collapse toggle) and the collapsed-icon-rail/hover-expand behavior.
 *
 * The quick shortcuts menu is waldur-shell's QuickShortcutsMenu, which the
 * micro-apps' AppShell uses too, listing useQuickShortcuts(). It renders its
 * trigger into SidebarBrand's `shortcutsButton` slot, so the menu anchors to
 * just that button. On mobile this row is not shown; AppHeader carries the
 * menu there.
 */
export const WaldurSidebarBrand = ({ onToggle }: WaldurSidebarBrandProps) => {
  const { theme } = useTheme();
  const { apps, links } = useQuickShortcuts();
  const { logo: sidebarLogo, mobileLogo } = getSidebarLogoSources(
    ENV.plugins.WALDUR_CORE,
    theme,
    getIconUrl,
  );

  const logo = (
    <Link state="profile.details">
      <SidebarLogo
        logo={sidebarLogo}
        mobileLogo={mobileLogo}
        title={ENV.plugins.WALDUR_CORE.SHORT_PAGE_TITLE}
      />
    </Link>
  );

  return (
    <QuickShortcutsMenu
      apps={apps}
      links={links}
      triggerClassName="group-data-[collapsible=icon]/panel:hidden"
    >
      {(trigger) => (
        <SidebarBrand
          logo={logo}
          onToggle={onToggle}
          shortcutsLabel={translate('Quick shortcuts')}
          shortcutsButton={trigger}
        />
      )}
    </QuickShortcutsMenu>
  );
};
