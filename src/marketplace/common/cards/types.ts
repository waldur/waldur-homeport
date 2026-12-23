import {
  NestedTag,
  Offering,
  MarketplaceCardStyleEnum,
} from 'waldur-js-client';

export type CardStyleType = MarketplaceCardStyleEnum;

export interface OfferingCardVariantProps {
  offering: Offering;
  className?: string;
  onTagClick?(tag: NestedTag): void;
}
