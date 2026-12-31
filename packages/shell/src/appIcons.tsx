import {
  CalculatorIcon,
  ChartPieSliceIcon,
  ClipboardTextIcon,
  CloudIcon,
  HouseIcon,
  Icon,
  IdentificationBadgeIcon,
  LifebuoyIcon,
  MegaphoneIcon,
  NotePencilIcon,
  SparkleIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';

/**
 * The icons an app can name in its package.json (`waldur.icon`), which the
 * quick shortcuts menu shows it by and its sidebar heading carries. A
 * fixed set, so the registry stays plain JSON and the bundle carries only
 * these; add one here for a new app.
 */
export const APP_ICONS: Record<string, Icon> = {
  calculator: CalculatorIcon,
  'chart-pie-slice': ChartPieSliceIcon,
  'clipboard-text': ClipboardTextIcon,
  cloud: CloudIcon,
  house: HouseIcon,
  'identification-badge': IdentificationBadgeIcon,
  lifebuoy: LifebuoyIcon,
  megaphone: MegaphoneIcon,
  'note-pencil': NotePencilIcon,
  sparkle: SparkleIcon,
  'squares-four': SquaresFourIcon,
};

/** The app icon `name` names, or null for none or an unknown one. */
export const appIcon = (name?: string | null) => {
  const AppIconComponent = name ? APP_ICONS[name] : undefined;
  return AppIconComponent ? <AppIconComponent weight="bold" /> : null;
};
