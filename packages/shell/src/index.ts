export { AppShell } from './AppShell';
export type { AppShellProps } from './AppShell';

export { bootstrapMicroApp, whenMicroAppBootstrapped } from './bootstrap';
export type { MicroAppBootstrapConfig } from './bootstrap';

export { createSharedStorage } from './sharedStorage';

export { useShellTheme } from './useShellTheme';
export {
  activeRoleNames,
  useCurrentUser,
  useCurrentUserSettled,
} from './useCurrentUser';
export { useShellLanguage } from './useShellLanguage';

export { UserMenu } from './UserMenu';
export type { CurrentUser } from './UserMenu';

export { useGrants } from './useGrants';
export { useManagedMutation } from './useManagedMutation';
export type { ManagedMutationProps } from './useManagedMutation';
export { useBatchMutation } from './useBatchMutation';

export {
  MICRO_APPS_FEATURE,
  fetchMicroApps,
  isMicroAppOffered,
  isMicroAppVisible,
  mergeFeatureFlags,
  portalBase,
  resetMicroAppsRegistry,
  useExternalLinks,
  useMicroApps,
} from './microApps';
export type {
  FeatureFlags,
  MicroAppEntry,
  MicroAppSettings,
  ShortcutsViewer,
} from './microApps';
export {
  fitsSetting,
  isListSetting,
  resolveMicroAppConfig,
  useMicroAppConfig,
} from './microAppConfig';
export type {
  MicroAppSettingDeclaration,
  MicroAppSettingType,
  MicroAppSettingValue,
} from './microAppConfig';
export { QuickShortcutsMenu, useAppShortcuts } from './QuickShortcutsMenu';
export type {
  AppShortcut,
  QuickShortcutsMenuProps,
} from './QuickShortcutsMenu';

export { createAppRouter } from './appRouter';
export type { AppRouter, AppRouterOptions } from './appRouter';
export { useAppUrlTab } from './useAppUrlTab';
export { portalRoot, portalUrl } from './portalUrl';
export { createPortalLinks } from './portalLinks';
export type { PortalLinks } from './portalLinks';
export {
  formatMoney,
  useCurrency,
  useFormatAmount,
  useFormatMoney,
} from './useFormatMoney';
export { APP_ICONS, appIcon } from './appIcons';
export { getSidebarLogoSources, SidebarLogo } from './SidebarLogo';
export type { SidebarLogoSettings } from './SidebarLogo';
