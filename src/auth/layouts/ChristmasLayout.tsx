import { useQuery } from '@tanstack/react-query';
import { Fragment, useMemo } from 'react';
import { useWindowSize } from 'react-use';

import { getIdentityProviders } from '@/administration/api';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { LanguageSelectorBox } from '@/i18n/LanguageSelectorBox';
import { FooterLinks } from '@/navigation/footer/FooterLinks';

import { AuthHeader } from '../AuthHeader';
import { AuthHeaderControls } from '../AuthHeaderControls';
import { LoginLogo } from '../LoginLogo';
import { LoginMethods } from '../LoginMethods';
import { PoweredBy } from '../PoweredBy';
import { useAuthFeatures } from '../useAuthFeatures';
import { UserAuthWarning } from '../UserAuthWarning';

import { CardSnow } from './CardSnow';
import { FlightName } from './christmasFlight';
import { ChristmasSleigh } from './ChristmasSleigh';
import { PeekingSanta } from './PeekingSanta';
import { SnowyForest } from './SnowyForest';
import { StarrySky } from './StarrySky';

import './ChristmasLayout.css';

const SNOWFLAKE_COUNT = 40;

/** The same screen sizes as in the media queries of ChristmasLayout.css. */
const getFlight = (width: number, height: number): FlightName => {
  if (width >= 1280) return 'wide';
  // Phones, also when they are held sideways
  if (width < 576 || height <= 500) return 'phone';
  return width < 768 ? 'compact' : 'tablet';
};

export const ChristmasLayout = () => {
  const features = useAuthFeatures();
  const { width, height } = useWindowSize();
  const flight = getFlight(width, height);

  const snowflakes = useMemo(
    () =>
      Array.from({ length: SNOWFLAKE_COUNT }, () => {
        const size = 4 + Math.random() * 7;
        return {
          left: `${Math.random() * 100}%`,
          width: size,
          height: size,
          animationDelay: `${Math.random() * -14}s`,
          animationDuration: `${9 + Math.random() * 6}s`,
        };
      }),
    [],
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['IdentityProvidersConfigurations'],
    queryFn: () => getIdentityProviders(),
  });

  return (
    <div className="layout-christmas">
      <div className="layout-christmas-decorations">
        <StarrySky />
        <SnowyForest />
        {snowflakes.map((style, index) => (
          <div key={index} className="christmas-snowflake" style={style} />
        ))}
      </div>
      <div className="layout-christmas-header">
        <LanguageSelectorBox />
        <AuthHeaderControls />
      </div>
      <div className="layout-christmas-content">
        <div className="layout-christmas-card">
          <div className="christmas-moon" />
          <CardSnow />
          {/* Each screen size has its own flight: start over on a new width, or
              the sleigh and the peeking Santa get out of step */}
          <Fragment key={`${width}-${flight}`}>
            <ChristmasSleigh flight={flight} />
            <PeekingSanta />
          </Fragment>
          <LoginLogo className="mb-2.5" />
          <AuthHeader />
          {isLoading ? (
            <LoadingSpinner />
          ) : error ? (
            <LoadingErred
              message={translate('Unable to load identity providers.')}
              loadData={refetch}
            />
          ) : data ? (
            <LoginMethods features={features} providers={data} />
          ) : null}
          <UserAuthWarning />
          <PoweredBy />
        </div>
      </div>
      <div className="layout-christmas-footer">
        <FooterLinks />
      </div>
    </div>
  );
};
