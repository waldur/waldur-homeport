import { ComponentType } from 'react';
import type { MarketplaceLayoutModeEnum } from 'waldur-js-client';

import { trackedLazy } from '@/navigation/pageLoading';

import { MarketplaceLayoutProps } from './types';

export type MarketplaceLayoutType = MarketplaceLayoutModeEnum;

export const LAYOUTS: Record<
  MarketplaceLayoutType,
  ComponentType<MarketplaceLayoutProps>
> = {
  classic: trackedLazy(() =>
    import('./ClassicLayout').then((m) => ({ default: m.ClassicLayout })),
  ),
  sidebar: trackedLazy(() =>
    import('./SidebarLayout').then((m) => ({ default: m.SidebarLayout })),
  ),
  carousel: trackedLazy(() =>
    import('./CarouselLayout').then((m) => ({ default: m.CarouselLayout })),
  ),
};
