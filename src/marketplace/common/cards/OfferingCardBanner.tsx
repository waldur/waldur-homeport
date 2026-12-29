import { CubeIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Offering } from 'waldur-js-client';

import { IconSquare, IconSquareSize } from 'waldur-ui';

import { getOfferingImage } from '../getOfferingImage';

/**
 * A card's banner: the offering's own image, or its logo on a light surface
 * in both themes (an uploaded logo comes in one version, drawn for light
 * backgrounds), or a neutral icon when it has neither.
 */
export const OfferingCardBanner: FC<{
  offering: Offering;
  stubSize: IconSquareSize;
}> = ({ offering, stubSize }) => {
  if (offering.image) {
    return (
      <img
        alt={offering.name}
        src={offering.image}
        className="w-full h-full object-cover"
      />
    );
  }
  const logo = getOfferingImage(offering);
  return (
    <div className="w-full h-full flex items-center justify-center bg-primary dark:bg-gray-dark-200">
      {logo ? (
        <img
          alt={offering.name}
          src={logo}
          className="w-full h-full object-contain p-2.5"
        />
      ) : (
        <IconSquare
          size={stubSize}
          aria-hidden
          className="dark:text-gray-dark-600 dark:border-gray-dark-300"
        >
          <CubeIcon weight="bold" />
        </IconSquare>
      )}
    </div>
  );
};
