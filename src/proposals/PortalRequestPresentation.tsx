import { FC, PropsWithChildren } from 'react';

import { RequestPresentationProvider } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';

import { usesCallVocabulary } from './presentation';

/**
 * Whether prices are concealed on this portal. A proposal has no customer or
 * project to take a narrower setting from, so only the global feature counts.
 * Where it is on, a cost column or line is left out rather than shown empty.
 */
export const pricesConcealed = () =>
  isFeatureVisible(MarketplaceFeatures.conceal_prices);

/** Gives the shared resource request components this portal's settings. */
export const PortalRequestPresentation: FC<PropsWithChildren> = ({
  children,
}) => (
  <RequestPresentationProvider
    value={{
      currency: ENV.plugins?.WALDUR_CORE?.CURRENCY_NAME,
      pricesConcealed: pricesConcealed(),
      callVocabulary: usesCallVocabulary(),
    }}
  >
    {children}
  </RequestPresentationProvider>
);
